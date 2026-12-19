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

---

## 11. Workflow Diagrams (Mermaid)

These diagrams visualize Sections 1–10 using the documented roles, APIs, database entities and decisions. They add no new behaviour. **Dashed nodes (`PENDING` / `GAP` / `CONTRADICTION`) mark branches that are unresolved in the current documentation**; they are visual placeholders, not resolved rules.

```mermaid
flowchart LR
    LEGEND["Solid line = documented flow<br/>Dashed line/node = pending decision, assumption or gap"] -.-> NOTE["See Section 11 notes and REQUIREMENTS.md Section 7"]
```

### 11.1 Authentication, Login & RBAC

**Diagram 1A — Authentication, registration, reset and session lifecycle**

```mermaid
flowchart TD
    REGV["Register form: name, email, password 8..72"] -->|"POST /api/v1/auth/register"| REG["Express: Zod validate; email lowercase+trim"]
    REG --> UQ{"Email unique?"}
    UQ -->|"No"| E409["409 conflict"]
    UQ -->|"Yes"| CREATED["Create User: role CUSTOMER, isActive true,<br/>authProviders ['LOCAL'], bcryptjs passwordHash"]
    CREATED --> ISSUE

    LOGV["Login form: email + password"] -->|"POST /api/v1/auth/login"| LOGIN["Find user by email; compare passwordHash"]
    LOGIN --> CRED{"User exists and password matches?"}
    CRED -->|"No"| E401["401 invalid credentials"]
    CRED -->|"Yes"| ACTIVE{"isActive === true?"}
    ACTIVE -->|"No"| E403["403 account inactive"]
    ACTIVE -->|"Yes"| ISSUE

    GOOV["Google sign-in"] -->|"POST /api/v1/auth/google<br/>(idToken or OAuth2 code - see pending node)"| GOOGLE["Verify Google token (google-auth-library,<br/>GOOGLE_CLIENT_ID); check email_verified"]
    GOOGLE --> GOK{"Valid Google identity?"}
    GOK -->|"No"| E401
    GOK -->|"Yes"| GUSER{"User exists by normalized email?"}
    GUSER -->|"Yes, isActive false"| E403
    GUSER -->|"Yes, active"| GLINK["Link googleId; add GOOGLE to authProviders"]
    GUSER -->|"No"| GNEW["Create User: role CUSTOMER,<br/>authProviders ['GOOGLE'], passwordHash null"]
    GLINK --> ISSUE
    GNEW --> ISSUE
    GOOGLE -.-> GFLOW["PENDING DECISION: exact Google flow<br/>POST idToken vs GET /auth/google + /auth/google/callback"]

    ISSUE["Issue HTTP-only cookies (SameSite Lax, Secure in prod):<br/>accessToken JWT { sub, role, storeId } ~15m;<br/>refreshToken JWT ~7d, SHA-256 hash in users.refreshTokenHash"]
    ISSUE --> REDIR["Client validates 'redirect' is a safe relative same-site path;<br/>else role home: CUSTOMER /, MANAGER /manager, ADMIN /admin"]

    FORGOTV["Forgot-password form"] -->|"POST /auth/forgot-password"| F1["Look up user by normalized email;<br/>if found and active: random 32-byte rawToken,<br/>store SHA-256 hash in passwordResetTokens<br/>expiresAt now+15m, invalidate prior unused tokens"]
    F1 --> F2["Send email link ${CLIENT_URL}/reset-password?token=...<br/>via Nodemailer/Resend (provider PENDING)"]
    F2 --> F3["Always return 200 generic message<br/>(no account enumeration)"]
    RESETV["Reset-password page with token"] -->|"POST /auth/reset-password"| R1["Hash token; find record where<br/>usedAt null AND expiresAt > now"]
    R1 --> ROK{"Valid unused token?"}
    ROK -->|"No"| RERR["400/422 invalid or expired token"]
    ROK -->|"Yes"| R2["bcryptjs newPassword -> users.passwordHash;<br/>add LOCAL to authProviders if missing;<br/>clear refreshTokenHash; set usedAt = now"]

    GUARD["Protected page guard<br/>(Next.js middleware / server layout)"] --> SESS{"Session valid?<br/>(accessToken or GET /auth/me -<br/>verification mechanism PENDING)"}
    SESS -->|"No"| LOGINREDIR["Redirect /login?redirect=<encoded path+query>"]
    SESS -->|"Access token expired"| REFRESH["POST /auth/refresh<br/>rotate refresh token, reissue cookies"]
    REFRESH -->|"Refresh valid"| GUARD
    REFRESH -->|"Refresh invalid"| LOGINREDIR
    SESS -->|"Yes"| ALLOW["Render protected route"]
    ALLOW --> LOGOUT["POST /auth/logout<br/>clear cookies + users.refreshTokenHash"]
    LOGOUT --> LOGINREDIR
```

**Diagram 1B — Express RBAC request pipeline**

```mermaid
flowchart TD
    REQ["Request /api/v1/* via Next.js rewrite proxy<br/>(same-origin cookies)"] --> PUBLIC{"Public endpoint?<br/>GET /products, /stores, /categories,<br/>auth endpoints"}
    PUBLIC -->|"Yes"| HANDLER["Controller / service"]
    PUBLIC -->|"No"| RA["requireAuth: verify accessToken"]
    RA --> TOK{"Token valid?"}
    TOK -->|"No"| E401["401 Unauthorized"]
    TOK -->|"Yes"| ACT{"users.isActive === true?"}
    ACT -->|"No"| E403X["401/403 inactive account"]
    ACT -->|"Yes"| ATTACH["Attach req.user = { sub, role, storeId }"]
    ATTACH --> ROLE{"requireRole(...):<br/>route allows req.user.role?"}
    ROLE -->|"No"| E403["403 Forbidden"]
    ROLE -->|"Yes"| MGR{"Manager route uses<br/>requireManagerStore?"}
    MGR -->|"MANAGER with missing/inactive store<br/>or non-MANAGER"| E403S["403 store not assigned/active<br/>or wrong role"]
    MGR -->|"Pass"| OWN{"Ownership / scope check in service"}
    OWN -->|"CUSTOMER: resource.customerId === req.user.sub"| OK["Controller / service executes"]
    OWN -->|"MANAGER: resource.storeId === req.user.storeId<br/>(storeId taken from token/session, never request)"| OK
    OWN -->|"ADMIN: platform scope per API.md"| OK
    OWN -->|"Mismatch"| E403
    OK --> RES["Success envelope { success, data }"]
    E401 --> C1["Client: one POST /auth/refresh then retry once;<br/>if still failing -> /login?redirect=<current path>"]
    E403 --> C2["Client: /forbidden for pages, toast.error for mutations"]
```

### 11.2 Product Browsing, Protected Details & Cart
Appended Mermaid workflow diagrams to docs/workflows/WORKFLOWS.md. No other file was touched, and nothing was committed.

Sections added
All new content is in docs/workflows/WORKFLOWS.md (only modified file, +299 lines):

Section 11 — Workflow Diagrams (Mermaid)
Legend distinguishing solid documented flows from dashed pending/gap nodes.
11.1 Authentication, Login & RBAC
Diagram 1A — register, login, Google, password reset, JWT issuance, protected-page/session refresh, logout.
Diagram 1B — Express requireAuth → requireRole → requireManagerStore → ownership pipeline.
11.2 Product Browsing, Protected Details & Cart
Diagram 2 — public Home/Shop query flow, protected /product/[productId] login redirect + redirect validation, role-based detail view, cart mutations and multi-store grouping.
11.3 Multi-Store Checkout, COD & Stripe
Diagram 3A — server-validated cart check, stock reservation/rollback, CheckoutGroup + per-store Order/Payment/Transaction, COD vs Stripe session initialization and redirect URLs.
Diagram 3B — raw-body signature verification, stripeWebhookEvents idempotency, verification guards before PAID, failure/expiry/refund event handling, stock restoration, cart handling and retry.
11.4 Order Lifecycle, Cancellation & Stock Restoration
Diagram 4A — PENDING → CONFIRMED → PROCESSING → READY_FOR_DELIVERY → OUT_FOR_DELIVERY → DELIVERED, plus cancellation triggers.
Diagram 4B — customer cancellation, stock restore, payment-method/status branches, Stripe failure/expiry webhooks, retry and refund lifecycle.
11.5 Manager & Admin Workflows
Diagram 5A — admin creates/promotes manager, manager dashboard/store/products/image upload/inventory/orders scope.
Diagram 5B — admin dashboard aggregations, users, stores, categories, orders and transactions.
11.6 Diagram Notes (Pending Branches & Contradictions Visible Above) — the unresolved items listed below.
Contradictions / pending decisions marked (not resolved)
Google OAuth flow — POST /auth/google { idToken } vs OAuth2 code flow undecided; email provider (Nodemailer vs Resend) also open.
Next.js middleware verification — local JWT verification vs calling /auth/me undecided.
Popularity/relevance sort — in REQUIREMENTS.md, unsupported by the API sort enum and database docs.
Delivery fee scope — flat per checkoutGroup remains an assumption; per-store split unresolved.
Stripe BDT charge currency — assumed pending Stripe account support confirmation.
COD payment state — order paymentStatus UNPAID (WORKFLOWS §6) vs default PENDING (DATABASE §2.8); no documented COD → PAID trigger.
Paid Stripe PENDING order cancellation — REFUND_PENDING vs blocking undecided; no admin refund endpoint or partial-refund rule for paid multi-store groups.
Unpaid Stripe PENDING order cancellation and manager-initiated CANCELLED — API DTO allows manager CANCELLED, but no state-machine/stock/refund rule is documented.
Manager store operational status — REQUIREMENTS.md says managers manage “operational status”; WORKFLOWS.md says managers cannot change store status or managerId.
Missing endpoints/workflows — manager-scoped product listing (including inactive products), admin manager listing/demotion/unassign, admin refund action, and a store approval workflow.
Verification
git status --short: M docs/workflows/WORKFLOWS.md only; docs/auth/ and docs/ui-ux/ remain untracked from the earlier approved spec task. No code, config, or other docs changed.
git diff --stat: 1 file changed, 299 insertions.
Diagram code was reviewed for Mermaid flowchart syntax (labels quoted, dashed branches used for pending items). No Mermaid renderer was installed or run, and no packages were added.
**Diagram 2 — Public catalogue to protected details and multi-store cart**

```mermaid
flowchart TD
    HOME["/ (public Home)<br/>3-slide hero; GET /categories;<br/>featured GET /products?limit=8&sort=discount_desc"] --> SHOP["/shop (public)"]
    SHOP --> LIST["GET /api/v1/products?page&limit&search&categoryId&storeId&<br/>minPrice&maxPrice&inStock&sort"]
    LIST --> QUERY["MongoDB query: isActive true AND store ACTIVE<br/>Returns items + meta: totalItems, totalPages,<br/>currentPage, limit, hasNextPage, hasPrevPage"]
    QUERY --> SORTP["CONTRADICTION/PENDING: REQUIREMENTS.md lists<br/>popularity/relevance sorting;<br/>API sort enum supports only newest,<br/>price_asc, price_desc, discount_desc"]
    QUERY --> GRID["Render active product cards<br/>(search/filter/sort/pagination kept in URL)"]
    GRID -->|"Click card"| PD["Navigate /product/[productId]"]
    PD --> GUARD{"Authenticated session?"}
    GUARD -->|"Guest"| LOGIN["Redirect /login?redirect=%2Fproduct%2F[id]"]
    LOGIN --> AUTH["Login / register / Google succeeds"]
    AUTH --> VALIDR{"redirect is safe relative same-site path?<br/>(starts with /, not //, no scheme)"}
    VALIDR -->|"Invalid"| ROLEHOME["Role home"]
    VALIDR -->|"Valid"| PD2["Return to /product/[productId]"]
    GUARD -->|"Authenticated"| FETCH["Express GET /api/v1/products/:id<br/>requireAuth (401 for guest)"]
    PD2 --> FETCH
    FETCH --> FOUND{"Product exists and available?"}
    FOUND -->|"No"| NF["404 / unavailable state"]
    FOUND -->|"Yes"| DETAIL["Protected product details:<br/>name, description, tags, unit, price/discount,<br/>stock status, store + category"]

    DETAIL --> ROLE{"Role?"}
    ROLE -->|"MANAGER / ADMIN"| VIEWONLY["View only (no purchase controls)"]
    ROLE -->|"CUSTOMER"| QTY["Select quantity 1..99"]
    QTY --> ADD["POST /cart/items { productId, quantity }"]
    ADD --> VAL{"Product active, store ACTIVE,<br/>stock >= total quantity?"}
    VAL -->|"No"| EITEM["400/409 item-level error"]
    VAL -->|"Yes"| UPSERT["Upsert item in customer's cart<br/>(one cart per customer, unitPriceSnapshot informational)"]
    UPSERT --> GETCART["GET /cart<br/>returns cart, groupedByStore, estimatedTotal<br/>(live price/stock recheck)"]
    GETCART --> CARTUI["Cart grouped by store:<br/>PATCH /cart/items/:productId quantity 1..99<br/>DELETE /cart/items/:productId<br/>DELETE /cart"]
    CARTUI -->|"Proceed to checkout"| CHECKOUT["/checkout (CUSTOMER only)<br/>-> Section 11.3 / Diagrams 3A-3B"]

    ADD -.-> GUESTCART["Guest hitting /cart or /cart/items<br/>redirects to login / gets 401 from API"]
    CARTUI -.-> DFCART["Delivery fee shown at checkout only;<br/>flat per checkoutGroup is an ASSUMPTION (pending, REQUIREMENTS 7 item 1)"]
```

### 11.3 Multi-Store Checkout, COD & Stripe

**Diagram 3A — Split checkout creation and payment initialization**

```mermaid
flowchart TD
    START["Customer submits checkout<br/>POST /api/v1/checkouts<br/>{ paymentMethod: COD | STRIPE, deliveryInfo }"] --> LOAD["Load customer's cart from MongoDB"]
    LOAD --> EMPTY{"Cart empty?"}
    EMPTY -->|"Yes"| E400["400 reject"]
    EMPTY -->|"No"| RECHECK["Fetch live products and stores:<br/>verify product isActive, store ACTIVE,<br/>product.stock >= item.quantity"]
    RECHECK --> VALID{"All items valid?"}
    VALID -->|"No"| EITEMS["400 item-level errors; no charge; no stock change"]
    VALID -->|"Yes"| CALC["Server computes all prices, discounts,<br/>per-store subtotals, flat deliveryFee per checkoutGroup,<br/>grandTotal (never trusts client totals)"]
    CALC -.-> DFNOTE["PENDING ASSUMPTION: delivery fee scope<br/>(flat per checkoutGroup vs per store) - REQUIREMENTS 7 item 1"]
    CALC --> RESERVE["Atomic stock reservation per item:<br/>guarded update { _id, isActive: true, stock: { $gte: qty } }<br/>with $inc stock: -qty<br/>(MongoDB transaction if Atlas supports it,<br/>else compensating rollback)"]
    RESERVE -->|"Any guard fails"| ROLLBACK["Rollback prior decrements;<br/>return item-level error"]
    RESERVE -->|"All succeed"| CREATE["Group items by storeId. Create:<br/>1 CheckoutGroup + 1 Order per store<br/>(orderStatus PENDING) + 1 Payment<br/>(transactionId GRN-TXN-...) + initial Transaction"]
    CREATE --> PM{"paymentMethod?"}

    PM -->|"COD"| COD1["Set COD payment state;<br/>clear customer cart"]
    COD1 --> COD2["Return { checkoutGroup, orders, payment }"]
    COD2 --> CODEND["Per-store orders PENDING,<br/>visible to customer and assigned manager"]
    COD1 -.-> CODPEND["PENDING/AMBIGUOUS: COD order paymentStatus<br/>'UNPAID' (WORKFLOWS 6) vs default 'PENDING' (DATABASE 2.8);<br/>no documented COD -> PAID trigger"]

    PM -->|"STRIPE"| STR1["Keep customer cart (do not clear)"]
    STR1 --> STR2["Backend creates Stripe Checkout Session:<br/>mode payment, client_reference_id = checkoutGroupId,<br/>metadata { checkoutGroupId, customerId },<br/>line items = per-store order totals + deliveryFee,<br/>success_url=/checkout/success?groupId=...&session_id={CHECKOUT_SESSION_ID},<br/>cancel_url=/checkout/cancelled?groupId=..."]
    STR2 --> STR3["Store stripeCheckoutSessionId + sessionExpiresAt;<br/>Payment status stays PENDING;<br/>return { checkoutGroup, orders, payment, checkoutUrl }"]
    STR3 --> HASURL{"checkoutUrl returned<br/>by POST /checkouts?"}
    HASURL -->|"Yes"| REDIR["Redirect browser to Stripe-hosted Checkout<br/>(card data never reaches Greenora)"]
    HASURL -->|"No"| INIT["POST /api/v1/payments/stripe/checkout-session<br/>(CUSTOMER owner, group PENDING, STRIPE):<br/>reuse open unexpired session, else create new;<br/>returns { checkoutUrl, sessionId, expiresAt }"]
    INIT --> REDIR
    STR2 -.-> CURP["PENDING: Stripe charge currency BDT<br/>requires account support confirmation (REQUIREMENTS 7 item 3)"]
    REDIR --> UX["Customer returns via success_url or cancel_url:<br/>UX ONLY - redirect/query session_id never changes payment state"]
    UX --> WH["Webhook-verified state update<br/>see Diagram 3B"]
    UX -.-> CANCELP["Cancel path: /checkout/cancelled?groupId=...;<br/>backend may call stripe.checkout.sessions.expire,<br/>which emits checkout.session.expired"]
```

**Diagram 3B — Stripe webhook verification, idempotency and payment transitions**

```mermaid
flowchart TD
    EV["Stripe event delivery<br/>POST /api/v1/payments/stripe/webhook"] --> RAW["Route mounted with raw body parser<br/>(express.raw type application/json)<br/>before global express.json"]
    RAW --> SIG["Verify Stripe-Signature with<br/>stripe.webhooks.constructEvent(rawBody, sig, STRIPE_WEBHOOK_SECRET)"]
    SIG --> SIGOK{"Signature valid?"}
    SIGOK -->|"No"| E400["400 - no state change"]
    SIGOK -->|"Yes"| DUP{"eventId already in stripeWebhookEvents?"}
    DUP -->|"Yes"| OKDUP["200 duplicate - no state re-application"]
    DUP -->|"No"| REC["Record event in stripeWebhookEvents<br/>(eventId unique; status PROCESSED/IGNORED/FAILED)"]
    REC --> TYPE{"Event type?"}

    TYPE -->|"checkout.session.completed<br/>payment_status = paid"| VERIFY["Verify before paid:<br/>client_reference_id/metadata = stored group;<br/>amount_total = round(grandTotal*100);<br/>currency matches payment.currency;<br/>Payment.status === PENDING"]
    TYPE -->|"checkout.session.completed<br/>payment_status != paid"| WAIT["Delayed method: keep PENDING;<br/>await async_payment_succeeded/failed"]
    TYPE -->|"checkout.session.async_payment_succeeded"| VERIFY
    TYPE -->|"checkout.session.async_payment_failed"| FAIL["Guarded from PENDING only:<br/>Payment FAILED (failureReason ASYNC_PAYMENT_FAILED);<br/>orders orderStatus CANCELLED, paymentStatus FAILED;<br/>group FAILED; Transaction FAILED"]
    TYPE -->|"checkout.session.expired"| EXP["Guarded from PENDING only:<br/>Payment EXPIRED (failureReason SESSION_EXPIRED);<br/>orders orderStatus CANCELLED, paymentStatus CANCELLED;<br/>group FAILED; Transaction EXPIRED"]
    TYPE -->|"refund.updated / charge.refunded"| REF["Reconcile refund: REFUND_PENDING -> REFUNDED<br/>(Transaction type REFUND); admin refund endpoint PENDING"]
    TYPE -->|"Other event"| IGN["Record IGNORED; return 200"]

    VERIFY --> VOK{"All checks pass and<br/>guarded transition from PENDING?"}
    VOK -->|"No"| BAD["Record FAILED/IGNORED;<br/>late or out-of-order: never auto-revive<br/>cancelled orders; manual reconciliation"]
    VOK -->|"Yes"| PAID["Payment PAID + stripePaymentIntentId + paidAt + stripeEventId;<br/>all child orders paymentStatus PAID (orderStatus stays PENDING);<br/>CheckoutGroup CONFIRMED;<br/>Transaction PAYMENT/PAID (stripeObjectId = paymentIntentId);<br/>clear customer cart; stock remains reserved"]
    PAID --> DONE["Mark event PROCESSED; return 200"]
    FAIL --> RESTORE["Restore reserved stock exactly once;<br/>keep customer cart"]
    EXP --> RESTORE
    RESTORE --> DONE2["Mark event PROCESSED; return 200"]
    REF --> DONE2
    DONE --> SUCCESSUI["Success page (UX): reads GET /checkouts/:id;<br/>shows PAID only after server state confirms"]
    PAID -.-> SUCCESSUI
    RESTORE --> RETRY["Retry: cart kept -> new POST /checkouts<br/>creates NEW group, orders, payment, session"]
    BAD --> DONE3["Return 200 (or 500 only on transient<br/>processing failure so Stripe retries)"]
```

### 11.4 Order Lifecycle, Cancellation & Stock Restoration

**Diagram 4A — Per-store order status transitions**

```mermaid
flowchart LR
    OP["PENDING<br/>(created at checkout; stock reserved)"] -->|"MANAGER: PATCH /manager/orders/:id/status<br/>(own store)"| OC["CONFIRMED"]
    OC -->|"MANAGER (own store)"| OPR["PROCESSING"]
    OPR -->|"MANAGER (own store)"| ORD["READY_FOR_DELIVERY"]
    ORD -->|"MANAGER (own store)"| OOD["OUT_FOR_DELIVERY"]
    OOD -->|"MANAGER (own store)"| ODL["DELIVERED"]
    OP -->|"CUSTOMER owner: PATCH /orders/:id/cancel<br/>OR Stripe failure/expiry webhook"| OCA["CANCELLED"]

    MANAGER_CANCEL["PENDING: API DTO allows MANAGER to send CANCELLED,<br/>but state machine only defines PENDING -> CANCELLED<br/>and no manager stock/refund rule is documented"] -.- OP
    COD_PAID["GAP/PENDING: no documented trigger marks COD<br/>order/payment as PAID (delivery/manager flow);<br/>dashboards count verified PAID payments only"] -.- ODL
```

**Diagram 4B — Cancellation, payment failure, expiry and stock restoration**

```mermaid
flowchart TD
    TRIG{"Trigger"}

    TRIG -->|"Customer: PATCH /orders/:id/cancel"| C1{"Order owner === req.user.sub<br/>AND orderStatus === PENDING?"}
    C1 -->|"No"| REJ["400/409 reject:<br/>CONFIRMED..DELIVERED and CANCELLED not cancellable"]
    C1 -->|"Yes"| C2["Atomic: orderStatus = CANCELLED,<br/>cancelledAt = now;<br/>restore item quantities to products.stock"]
    C2 --> C3{"paymentMethod / paymentStatus?"}
    C3 -->|"COD"| C4["order.paymentStatus = CANCELLED"]
    C3 -->|"STRIPE + order.paymentStatus PAID"| C5["order.paymentStatus = REFUND_PENDING;<br/>Transaction type REFUND status REFUND_PENDING;<br/>Stripe refund against payments.stripePaymentIntentId"]
    C5 -.-> C6["PENDING DECISION (REQUIREMENTS 7 item 2):<br/>REFUND_PENDING vs blocking cancellation of paid<br/>PENDING orders; no admin refund endpoint yet"]
    C3 -->|"STRIPE + order.paymentStatus not PAID"| C7["GAP: unpaid Stripe PENDING order cancellation,<br/>payment/session state not explicitly documented"]

    TRIG -->|"Stripe webhook: checkout.session.async_payment_failed"| F1["Guarded from PENDING only:<br/>Payment FAILED; orders orderStatus CANCELLED + paymentStatus FAILED;<br/>group FAILED; Transaction FAILED"]
    F1 --> F2["Restore reserved stock exactly once;<br/>keep cart"]
    TRIG -->|"Stripe webhook: checkout.session.expired<br/>(incl. customer cancel via sessions.expire)"| X1["Guarded from PENDING only:<br/>Payment EXPIRED; orders orderStatus CANCELLED + paymentStatus CANCELLED;<br/>group FAILED; Transaction EXPIRED"]
    X1 --> X2["Restore reserved stock exactly once;<br/>keep cart"]
    X2 --> RETRY["Retry = new POST /checkouts:<br/>new group, orders, payment, session"]

    TRIG -->|"Stripe webhook: paid event"| P1["Verified paid transition<br/>(Diagram 3B): Payment/orders PAID,<br/>group CONFIRMED, cart cleared, stock stays reserved"]
    TRIG -->|"Manager: PATCH /manager/orders/:id/status"| M1["State machine validated transition<br/>(see Diagram 4A); no stock change"]
    M1 -.-> M2["PENDING: manager-initiated CANCELLED<br/>stock restoration/refund handling undefined"]

    P1 -.-> R1["Refund lifecycle (endpoint PENDING):<br/>PAID -> REFUND_PENDING -> REFUNDED<br/>(or FAILED if Stripe rejects)<br/>reconciled via refund.updated / charge.refunded"]
    R1 -.-> R2["PENDING: partial refund of one store order<br/>inside a PAID multi-store group undefined"]
```

### 11.5 Manager & Admin Workflows

**Diagram 5A — Store Manager onboarding and operations**

```mermaid
flowchart TD
    A1["ADMIN: POST /api/v1/admin/managers<br/>either { userId: existing CUSTOMER }<br/>or { name, email, password } + storeId"] --> A2{"storeId exists?"}
    A2 -->|"No"| AERR["400/404 error"]
    A2 -->|"Yes"| A3["Set user role = MANAGER, storeId;<br/>set store.managerId = user._id"]
    A4["Managers cannot self-register as MANAGER"] -.-> A1
    A3 --> LOGIN["Manager login -> role home /manager<br/>Guard requires role MANAGER + assigned active store"]
    LOGIN --> DASH["GET /dashboards/manager?days=7/30/90<br/>Aggregation starts with $match storeId (from req.user);<br/>KPIs: products, in stock, low stock, out of stock,<br/>orders by status, store revenue, top products, recent orders"]
    DASH --> STORE["Store: GET/PATCH /api/v1/manager/store<br/>update name, description, address, phone, imageUrl<br/>(image via POST /uploads/image -> ImgBB URL)"]
    STORE -.-> STOREP["CONTRADICTION/PENDING: REQUIREMENTS 3.1.D1 says<br/>managers manage 'operational status';<br/>WORKFLOWS 5 says managers cannot change status<br/>or managerId"]
    DASH --> PROD["Products: POST /products<br/>(storeId forced from req.user.storeId, active store required);<br/>PATCH/DELETE /products/:id (own store only)"
    PROD --> PRODIMG["Image upload: POST /uploads/image<br/>multer memory <=5MB, MIME + magic bytes,<br/>ImgBB upload, store returned URL in MongoDB"]
    PROD --> INV["Inventory: update stock and lowStockThreshold<br/>via PATCH /products/:id; reflect out-of-stock/low-stock"]
    PROD -.-> PRODGAP["GAP: no manager-scoped product listing API;<br/>public GET /products returns active products<br/>from ACTIVE stores only"]
    DASH --> MORD["Orders: GET /manager/orders (storeId from req.user)<br/>GET /orders/:id (own store scope)<br/>PATCH /manager/orders/:id/status (state machine)"]
    MORD -.-> MCANCEL["PENDING: manager CANCELLED transition and<br/>resulting stock/refund rule undefined (Diagram 4A)"]
```

**Diagram 5B — Admin management and platform reporting**

```mermaid
flowchart TD
    ADMIN["Admin login -> /admin<br/>requireRole ADMIN"] --> ADASH["GET /dashboards/admin?days=7/30/90<br/>MongoDB aggregations: users by role/active,<br/>active stores, products, orders by status,<br/>verifiedRevenue (verified PAID only),<br/>revenueSeries, recentTransactions, topProducts"]
    ADASH --> USERS["GET /admin/users (paginated filters)<br/>PATCH /admin/users/:id/status { isActive }"]
    USERS --> MGRS["POST /admin/managers: promote existing user<br/>or create new + storeId -> role MANAGER,<br/>store.managerId = user._id"]
    MGRS -.-> MGRGAP["GAP: no admin manager listing or<br/>demotion/unassign endpoint specified"]
    ADASH --> STORES["GET/POST /admin/stores; PATCH /admin/stores/:id<br/>(fields + status PENDING/ACTIVE/INACTIVE;<br/>DB default ACTIVE; assign managerId)"]
    STORES -.-> STOREGAP["PARTIAL/PENDING: REQUIREMENTS says admin reviews<br/>and approves stores; no approval workflow<br/>is documented (status enum exists)"]
    ADASH --> CATS["POST/PATCH/DELETE /admin/categories<br/>images via /uploads/image (ImgBB URL);<br/>DELETE sets isActive false when products exist"]
    ADASH --> ORDERS["GET /admin/orders (all orders, filters)<br/>GET /orders/:id (any order) - read only"]
    ADASH --> TXN["GET /admin/transactions (paginated;<br/>filters method COD/STRIPE, status)<br/>including REFUND_PENDING rows"]
    TXN -.-> REFGAP["PENDING: admin refund endpoint and<br/>partial-refund rule for multi-store paid groups<br/>(REQUIREMENTS 7 item 4)"]
    ADASH --> NOSTATIC["All dashboard numbers computed dynamically<br/>via aggregation pipelines - no hardcoded stats"]
```

### 11.6 Diagram Notes (Pending Branches & Contradictions Visible Above)

The dashed branches above are the unresolved items already present in the existing documents; they are not fixed by this diagram set:

1. **Google OAuth flow** — API/WORKFLOWS allow `POST /auth/google { idToken }` or OAuth2 code flow; not locked. Email provider (Nodemailer vs Resend) also still open.
2. **Next.js middleware verification** — guard checks session via `accessToken` or `/auth/me`; mechanism not decided.
3. **Popularity/relevance sort** — REQUIREMENTS mentions it; API sort enum and DATABASE do not support it.
4. **Delivery fee scope** — flat per `checkoutGroup` remains an assumption.
5. **Stripe charge currency** — BDT assumed pending Stripe account support confirmation.
6. **COD payment state** — order `paymentStatus` `UNPAID` vs `PENDING` is ambiguous, and no trigger marks COD as `PAID`.
7. **Paid `PENDING` order cancellation** — `REFUND_PENDING` vs blocking remains pending; refund API endpoint and partial refunds are unspecified.
8. **Unpaid Stripe `PENDING` order cancellation** and **manager-initiated cancellation** have no documented stock/refund rule.
9. **Manager store operational status** — REQUIREMENTS vs WORKFLOWS contradiction (managers vs admin control of `status`).
10. **Missing endpoints** — manager-scoped product listing, admin manager listing/demotion, admin refund action; store approval workflow is not detailed.
