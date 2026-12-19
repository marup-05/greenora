# Greenora – Critical Workflows & Integration Specifications

**Related Docs:** [REQUIREMENTS.md](../requirements/REQUIREMENTS.md) | [GREENORA_ARCHITECTURE.md](../architecture/GREENORA_ARCHITECTURE.md) | [DATABASE.md](../database/DATABASE.md) | [API.md](../api/API.md)

---

## 1. Custom JWT Authentication & Same-Origin Proxy
1. **Next.js Proxy:** Next.js `next.config.ts` rewrites `/api/v1/*` to `SERVER_URL/api/v1/*` so Express auth cookies (`accessToken`, `refreshToken`) are **first-party** (`HttpOnly`, `SameSite=Lax`, `Secure` in production) and work seamlessly in Next.js App Router SSR (`cookies()`), middleware, and browser `fetch` calls.
2. **Tokens:**
   - `accessToken`: short-lived JWT (e.g., `15m`) carrying `{ sub: userId, role, storeId }`.
   - `refreshToken`: longer-lived JWT (e.g., `7d`), SHA-256 hashed and stored in `users.refreshTokenHash` for rotation and revocation on logout.
3. **RBAC Middleware (Express):**
   - `requireAuth`: verifies `accessToken`, confirms `user.isActive === true`, attaches `req.user`.
   - `requireRole(...roles)`: verifies `req.user.role` matches allowed roles.
   - `requireManagerStore`: verifies `req.user.role === 'MANAGER'` and `req.user.storeId` is present and active.

---

## 2. Protected Product Details & Redirect-Back
1. Guest visits `/product/[productId]`.
2. Next.js middleware / server guard checks session (`accessToken` or `/auth/me`).
3. If unauthenticated, redirect to `/login?redirect=/product/[productId]`.
4. After email/password or Google login succeeds, client validates `redirect` is a **safe relative same-site path** (starts with `/`, does not start with `//`, no protocol scheme) and navigates back to `/product/[productId]`.
5. Express `GET /api/v1/products/:id` independently enforces `requireAuth` (`401` if guest).

---

## 3. Google OAuth Workflow
1. Client initiates Google Sign-In (Google Identity Services / OAuth2) and sends `{ idToken }` (or OAuth code) to `POST /api/v1/auth/google`.
2. Express verifies the Google ID token via `google-auth-library` (`verifyIdToken`) using `GOOGLE_CLIENT_ID` and checks `email_verified === true`.
3. **User Resolution:**
   - Find user by normalized `email`.
   - If found and `isActive === false`, reject with `403`.
   - If found and active, link `googleId` and add `'GOOGLE'` to `authProviders` if not already linked.
   - If not found, create a new user with `role: 'CUSTOMER'`, `authProviders: ['GOOGLE']`, `passwordHash: null`.
4. Express issues `accessToken` + `refreshToken` HTTP-only cookies and returns `{ user }`.
5. Client applies the safe `redirect` parameter if present.

---

## 4. Email Password Reset Workflow
1. User submits email to `POST /api/v1/auth/forgot-password`.
2. Express looks up `users` by normalized email. If found and `isActive`:
   - Generate a cryptographically random 32-byte hex token (`rawToken`).
   - Store `SHA-256(rawToken)` in `passwordResetTokens` with `expiresAt = now + 15m` (invalidate prior unused tokens for that user).
   - Send reset email via **Nodemailer (SMTP)** or **Resend** containing `${CLIENT_URL}/reset-password?token=${rawToken}`.
3. Always return `200 OK` with a generic message to prevent account enumeration.
4. User submits `{ token, newPassword }` to `POST /api/v1/auth/reset-password`.
5. Express hashes `token`, finds matching record where `usedAt === null` and `expiresAt > now`, hashes `newPassword` with `bcryptjs`, updates `users.passwordHash`, adds `'LOCAL'` to `authProviders` if missing, clears `refreshTokenHash`, and marks `usedAt = now`.

---

## 5. Admin Manager Onboarding & Store Management
1. Store Managers **cannot** self-register as `MANAGER`.
2. **Admin Flow (`POST /api/v1/admin/managers`):**
   - Admin selects an existing `CUSTOMER` (by `userId`) or provides new manager credentials (`name`, `email`, `password`) plus target `storeId`.
   - Express verifies `storeId` exists and updates user `role = 'MANAGER'`, `storeId`, and `stores.managerId = user._id`.
3. **Manager Store Flow (`GET/PATCH /api/v1/manager/store`):**
   - Manager views and updates only their assigned store (`req.user.storeId`) — e.g., `name`, `description`, `address`, `phone`, `imageUrl` (via ImgBB upload). Managers cannot change `status` (`ACTIVE`/`INACTIVE`) or reassign `managerId`.

---

## 6. Multi-Store Cart, Split Checkout & Stock Reservation
1. **Cart:** Customers add products from any `ACTIVE` store into `carts`.
2. **Checkout (`POST /api/v1/checkouts`):**
   - Load customer's `cart` from MongoDB. Reject if empty.
   - Fetch live `products` and `stores` from MongoDB; verify each item's product is `isActive`, its store is `ACTIVE`, and `product.stock >= item.quantity`.
   - Compute all prices, discounts, per-store subtotals, flat `deliveryFee` per `checkoutGroup` *(assumed; see `REQUIREMENTS.md` Section 7)*, and `grandTotal` strictly on the server.
   - **Atomic Stock Reservation:** Decrement `stock` for each item using guarded atomic updates (`{ _id, isActive: true, stock: { $gte: qty } }` with `$inc: { stock: -qty }`, wrapped in a MongoDB transaction if Atlas supports it, or compensating rollback on failure).
   - Group items by `storeId` and create one `Order` per store (`orderStatus: 'PENDING'`) + one `CheckoutGroup` + one `Payment` (`transactionId: GRN-TXN-...`) + one initial `Transaction` record.
   - **If `COD`:** Clear customer's `cart`, set `paymentStatus: 'UNPAID'` (or `'PENDING'` COD), return `{ checkoutGroup, orders, payment }`.
   - **If `STRIPE`:** Keep the customer's `cart` (do not clear it). Create a Stripe Checkout Session from the backend with `mode: 'payment'`, `client_reference_id = checkoutGroupId`, metadata `{ checkoutGroupId, customerId }`, line items equal to the per-store order totals plus the flat `deliveryFee`, `success_url = ${CLIENT_URL}/checkout/success?groupId=...&session_id={CHECKOUT_SESSION_ID}`, and `cancel_url = ${CLIENT_URL}/checkout/cancelled?groupId=...`. Store `stripeCheckoutSessionId` and `sessionExpiresAt` on the `Payment` (status stays `PENDING`). `POST /checkouts` returns `{ checkoutGroup, orders, payment, checkoutUrl }`; the payment initialization endpoint returns `{ checkoutUrl, sessionId, expiresAt }`.
   - **Retry behaviour:** If the group is still `PENDING` and its Stripe session is open and unexpired, reuse and return the same `checkoutUrl`. If the session has expired or payment failed/cancelled, the group is already terminal (orders cancelled, stock restored, cart kept); a retry is a new `POST /checkouts` that creates a **new** checkout group, orders, payment and Stripe Checkout Session.

---

## 7. Stripe Checkout Session, Webhook Verification & Payment Status Workflow
1. **Initialization (`POST /api/v1/payments/stripe/checkout-session`):**
   - Express verifies the customer owns the checkout group, the group is `PENDING`, and `paymentMethod === 'STRIPE'`.
   - Recompute/lock the amount from server data; never accept a client-supplied amount. Convert the server-calculated `grandTotal` to the currency minor unit (e.g., `Math.round(grandTotal * 100)`). Charge currency is `BDT` pending confirmation of Stripe account support (see `REQUIREMENTS.md` Section 7).
   - If the group's payment is `PENDING` and has an open `stripeCheckoutSessionId` with `sessionExpiresAt > now`, return that session's `checkoutUrl`. Otherwise create a new Stripe Checkout Session (`stripe.checkout.sessions.create`) with `mode: 'payment'`, `client_reference_id = checkoutGroupId`, metadata `{ checkoutGroupId, customerId }`, line items from the per-store order totals plus `deliveryFee`, and the `success_url` / `cancel_url` defined in Section 6.
   - Store `stripeCheckoutSessionId` and `sessionExpiresAt`; keep `payments.status = 'PENDING'`. If Stripe session creation fails, leave the group/orders `PENDING` and return a retryable error (no stock or state change).
2. **Redirect:** Return `{ checkoutUrl, sessionId, expiresAt }`; the browser is redirected to Stripe-hosted Checkout. Stripe handles all card data; Greenora never sees or stores it. The `success_url` and `cancel_url` are UX destinations only — **no payment state is changed from a redirect or query-string `session_id`**.
3. **Webhook endpoint (`POST /api/v1/payments/stripe/webhook`):**
   - Mount this route with raw-body parsing (`express.raw({ type: 'application/json' })`) **before** the global JSON parser, because signature verification requires the exact raw body.
   - Verify `Stripe-Signature` with `stripe.webhooks.constructEvent(rawBody, sig, STRIPE_WEBHOOK_SECRET)`. Invalid/missing signature → `400` with no state change.
   - Acknowledge quickly with `200`; return `500` only on transient processing failures so Stripe retries.
4. **Idempotency:**
   - Record each event by unique `eventId` in `stripeWebhookEvents` (`PROCESSED | IGNORED | FAILED`). A duplicate `eventId` is acknowledged `200` without re-applying state.
   - Apply state transitions with guarded conditional updates that require the current status to be `PENDING` (or the expected prior state), so concurrent or out-of-order deliveries cannot double-apply payments or stock restoration.
5. **Verification before marking paid:**
   - Session reference (`client_reference_id` / metadata `checkoutGroupId`) matches the stored `Payment`.
   - `session.amount_total` equals the server-calculated `checkoutGroup.grandTotal` in minor units and `session.currency` matches `payment.currency`.
   - `session.payment_status === 'paid'` (or the event is `checkout.session.async_payment_succeeded`).
   - `Payment.status` is still `PENDING` (otherwise treat as duplicate/late and log).
6. **On success (`checkout.session.completed` with `payment_status === 'paid'`, or `checkout.session.async_payment_succeeded`):**
   - Set `payments.status = 'PAID'`, store `stripePaymentIntentId`, `paidAt`, `stripeEventId`.
   - Set all child `orders.paymentStatus = 'PAID'` (order fulfillment status stays `PENDING` until the store manager confirms).
   - Set `checkoutGroups.status = 'CONFIRMED'`.
   - Append a `Transaction` (`type: 'PAYMENT'`, `status: 'PAID'`, `stripeObjectId = paymentIntentId`).
   - Clear the customer's `cart`; leave reserved stock decremented.
7. **On failed payment (`checkout.session.async_payment_failed`):**
   - Only from `PENDING`: set `payments.status = 'FAILED'`, `failureReason = 'ASYNC_PAYMENT_FAILED'`; set child `orders.orderStatus = 'CANCELLED'`, `orders.paymentStatus = 'FAILED'`; set `checkoutGroups.status = 'FAILED'`; append a `Transaction` (`FAILED`).
   - **Restore reserved stock exactly once** and keep the customer's `cart` for retry.
8. **On expiry or cancellation (`checkout.session.expired`):**
   - Only from `PENDING`: set `payments.status = 'EXPIRED'`, `failureReason = 'SESSION_EXPIRED'`; set child `orders.orderStatus = 'CANCELLED'`, `orders.paymentStatus = 'CANCELLED'`; set `checkoutGroups.status = 'FAILED'`; append a `Transaction` (`EXPIRED`).
   - **Restore reserved stock exactly once** and keep the customer's `cart`.
   - Customer cancel path: Stripe returns the browser to `/checkout/cancelled?groupId=...`; the backend may call `stripe.checkout.sessions.expire` for the open session, and the resulting `checkout.session.expired` webhook applies this transition. The cancel redirect itself never mutates state.
9. **Late or out-of-order events:** If a paid event arrives after a payment was already `FAILED`/`EXPIRED` (or any event contradicts a terminal state), do not auto-revive cancelled orders; record the event in `stripeWebhookEvents` as `FAILED`/`IGNORED` and flag the group for manual reconciliation.
10. **Refunds (endpoint design pending):** Refunds are issued through Stripe against `payments.stripePaymentIntentId` for a `PAID` payment. Lifecycle: `PAID → REFUND_PENDING → REFUNDED` (or `FAILED` if Stripe rejects), with a `Transaction` (`type: 'REFUND'`, `stripeObjectId = refundId`) audit record; reconcile completion via verified `refund.updated` / `charge.refunded` webhooks. No admin refund API endpoint or partial-refund rule for one store order inside a paid multi-store group is specified yet (see `REQUIREMENTS.md` Section 7, pending item 4).
11. **Secrets:** `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` remain server-side environment variables only; no `NEXT_PUBLIC_STRIPE_*` key is required for hosted Checkout redirects.

---

## 8. Order Cancellation & Refund Policy
1. **Customer Cancellation (`PATCH /api/v1/orders/:id/cancel`):**
   - Allowed **only** if `order.customerId === req.user.sub` AND `order.orderStatus === 'PENDING'`.
   - Reject with `400/409` if `orderStatus` is `CONFIRMED`, `PROCESSING`, `READY_FOR_DELIVERY`, `OUT_FOR_DELIVERY`, `DELIVERED`, or `CANCELLED`.
   - Atomically update `orderStatus = 'CANCELLED'`, `cancelledAt = now`, and restore item quantities to `products.stock`.
   - **Payment State Handling (Documented Assumption):**
     - If `paymentMethod === 'COD'`, set `order.paymentStatus = 'CANCELLED'`.
     - If `paymentMethod === 'STRIPE'` and `order.paymentStatus === 'PAID'`, set `order.paymentStatus = 'REFUND_PENDING'` and create a `Transaction` (`type: 'REFUND', status: 'REFUND_PENDING'`) for Admin reconciliation via a Stripe refund against `payments.stripePaymentIntentId` (refund endpoint design pending; see Section 7 step 10). *(Requires stakeholder confirmation if paid Stripe orders should instead block customer cancellation.)*

---

## 9. ImgBB Backend-Proxied Image Upload Workflow
1. Client `<input type="file" accept="image/jpeg,image/png,image/webp">` sends `FormData` to `POST /api/v1/uploads/image`.
2. Express `multer` (memory storage, `5 MB` limit) receives the file buffer.
3. Express validates file size, MIME type, and magic-byte header.
4. Express sends base64/multipart payload to `https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`.
5. Express returns `{ imageUrl: data.data.url }` to the client.
6. Client submits `imageUrl` when creating/updating a Product, Category, Store, or Profile; MongoDB stores only the URL.

---

## 10. Gemini AI Live Catalogue Retrieval & Grounding Strategy
To prevent hallucinations (fabricated products, prices, or stock) and stay within prompt/96h limits:
1. **Intent & Keyword Extraction:** Given `message` (or `/ai/recommendations` filters), Express extracts keywords, optional `categoryId`, and `budgetMax` (using lightweight regex/tokenization).
2. **Live MongoDB Retrieval:** Express queries `products` (`isActive: true`, `stock > 0`, joined with active `stores` & `categories`) using MongoDB `$text` search (or normalized tag/category/price filter) and selects the **top 12–15 matching products** (projecting only `_id`, `name`, `effectivePrice`, `discountPercent`, `unit`, `stock`, `storeName`, `categoryName`, `imageUrl`).
3. **Fallback Context:** If keyword search returns 0 items, fetch top 10 in-stock featured/discounted products so Gemini can suggest valid alternatives.
4. **Grounded Prompting:** System prompt instructs Gemini (`GEMINI_API_KEY` server-only) to:
   - Answer using **only** the JSON catalogue snippet provided in the prompt.
   - Never invent product names, prices, or availability.
   - Return structured JSON (or text + cited `productIds[]`) so Express can attach verified `ProductSummary[]` objects directly from MongoDB before responding to the client.
