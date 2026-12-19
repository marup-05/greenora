# Greenora – REST API Specification

**Base URL:** `/api/v1` (proxied via Next.js `/api/v1/*` rewrites to Express `SERVER_URL/api/v1/*` for same-origin HTTP-only cookies)  
**Validation:** Zod schemas on all `body`, `query`, and `params`  
**Related Docs:** [REQUIREMENTS.md](../requirements/REQUIREMENTS.md) | [GREENORA_ARCHITECTURE.md](../architecture/GREENORA_ARCHITECTURE.md) | [DATABASE.md](../database/DATABASE.md) | [WORKFLOWS.md](../workflows/WORKFLOWS.md)

---

## 1. Standard Response & Error Format

### Success Envelope
```json
{
  "success": true,
  "message": "Optional human-readable message",
  "data": {}
}
```

### Paginated List Envelope
```json
{
  "success": true,
  "data": {
    "items": [],
    "meta": {
      "totalItems": 120,
      "totalPages": 10,
      "currentPage": 1,
      "limit": 12,
      "hasNextPage": true,
      "hasPrevPage": false
    }
  }
}
```

### Error Envelope
```json
{
  "success": false,
  "message": "Validation failed",
  "errorCode": "VALIDATION_ERROR",
  "errors": [
    { "field": "email", "message": "Invalid email address" }
  ]
}
```
**Standard HTTP Status Codes:** `200 OK`, `201 Created`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `422 Unprocessable Entity`, `429 Too Many Requests`, `500 Internal Server Error`.

---

## 2. Authentication & Account (`/auth`)

| Method & Path | Access | Request DTO (Zod) | Response `data` |
| :--- | :--- | :--- | :--- |
| `POST /auth/register` | Public | `{ name: string(2..80), email: email, password: string(8..72) }` | `{ user }` + sets HTTP-only `accessToken` & `refreshToken` cookies |
| `POST /auth/login` | Public | `{ email: email, password: string(1..72) }` | `{ user }` + sets HTTP-only cookies |
| `POST /auth/google` | Public | `{ idToken: string }` (or OAuth2 code flow via `GET /auth/google` & `/auth/google/callback`) | `{ user }` + sets HTTP-only cookies |
| `POST /auth/refresh` | Cookie (`refreshToken`) | None | Rotates cookies, returns `{ user }` |
| `POST /auth/logout` | Authenticated | None | Clears auth cookies & invalidates `refreshTokenHash` |
| `GET /auth/me` | Authenticated | None | `{ user: { _id, name, email, image, role, storeId, isActive } }` |
| `POST /auth/forgot-password` | Public | `{ email: email }` | `{ message }` (always returns `200` to prevent email enumeration) |
| `POST /auth/reset-password` | Public | `{ token: string(min 32), newPassword: string(8..72) }` | `{ message }` |

---

## 3. Products (`/products`)

| Method & Path | Access | Request / Query DTO (Zod) | Response `data` |
| :--- | :--- | :--- | :--- |
| `GET /products` | Public | Query: `page` (int >=1, default 1), `limit` (int 1..50, default 12), `search` (string, max 100), `categoryId` (ObjectId), `storeId` (ObjectId), `minPrice` (number >=0), `maxPrice` (number >=0), `inStock` (`'true' \| 'false'`), `sort` (`'newest' \| 'price_asc' \| 'price_desc' \| 'discount_desc'`, default `'newest'`) | `{ items, meta }` (only `isActive: true` products from `ACTIVE` stores) |
| `GET /products/:id` | **Authenticated** (`401` if guest) | Param: `id` (ObjectId) | `{ product }` (populated with `category` and `store`) |
| `POST /products` | `MANAGER` (active store) | `{ name, description, tags?, categoryId, imageUrl, price, discountPercent?, unit, stock, lowStockThreshold? }` | `{ product }` (`storeId` forced from `req.user.storeId`) |
| `PATCH /products/:id` | `MANAGER` (owner) / `ADMIN` | Partial product fields | `{ product }` |
| `DELETE /products/:id` | `MANAGER` (owner) / `ADMIN` | Param: `id` (ObjectId) | `{ message }` (soft-deactivate `isActive: false` if referenced by orders) |

---

## 4. Media Uploads (`/uploads`)

| Method & Path | Access | Request (Multipart) | Response `data` |
| :--- | :--- | :--- | :--- |
| `POST /uploads/image` | Authenticated (`MANAGER`, `ADMIN`, or `CUSTOMER` for avatar) | `multipart/form-data` field `image` (max 5 MB; `image/jpeg`, `image/png`, `image/webp`) | `{ imageUrl: string }` |

---

## 5. Stores (`/stores` & `/manager/store`)

| Method & Path | Access | Request / Query DTO (Zod) | Response `data` |
| :--- | :--- | :--- | :--- |
| `GET /stores` | Public | Query: `page`, `limit`, `search` | `{ items, meta }` (`status: 'ACTIVE'` stores) |
| `GET /stores/:id` | Public | Param: `id` (ObjectId) | `{ store }` |
| `GET /manager/store` | `MANAGER` | None | `{ store }` (resolved via `req.user.storeId`) |
| `PATCH /manager/store` | `MANAGER` | `{ name?, description?, address?, phone?, imageUrl? }` | `{ store }` |

---

## 6. Categories (`/categories`)

| Method & Path | Access | Request / Query DTO (Zod) | Response `data` |
| :--- | :--- | :--- | :--- |
| `GET /categories` | Public | Query: `activeOnly` (`'true' \| 'false'`, default `'true'`) | `{ items }` |
| `POST /admin/categories` | `ADMIN` | `{ name, description?, imageUrl, isActive? }` | `{ category }` |
| `PATCH /admin/categories/:id` | `ADMIN` | Partial category fields | `{ category }` |
| `DELETE /admin/categories/:id` | `ADMIN` | Param: `id` | `{ message }` (prevents hard delete if products exist; sets `isActive: false`) |

---

## 7. Multi-Store Cart (`/cart`)

| Method & Path | Access | Request DTO (Zod) | Response `data` |
| :--- | :--- | :--- | :--- |
| `GET /cart` | `CUSTOMER` | None | `{ cart, groupedByStore, estimatedTotal }` (live price/stock check) |
| `POST /cart/items` | `CUSTOMER` | `{ productId: ObjectId, quantity: int(1..99) }` | `{ cart }` (validates product active & `stock >= totalQty`) |
| `PATCH /cart/items/:productId` | `CUSTOMER` | `{ quantity: int(1..99) }` | `{ cart }` |
| `DELETE /cart/items/:productId` | `CUSTOMER` | Param: `productId` (ObjectId) | `{ cart }` |
| `DELETE /cart` | `CUSTOMER` | None | `{ message }` |

---

## 8. Checkout & Orders (`/checkouts`, `/orders`, `/manager/orders`)

| Method & Path | Access | Request / Query DTO (Zod) | Response `data` |
| :--- | :--- | :--- | :--- |
| `POST /checkouts` | `CUSTOMER` | `{ paymentMethod: 'COD' \| 'STRIPE', deliveryInfo: { name, phone, address, note? } }` | `{ checkoutGroup, orders, payment, checkoutUrl? }` |
| `GET /checkouts/:id` | `CUSTOMER` (owner) | Param: `id` (ObjectId) | `{ checkoutGroup, orders, payment }` |
| `GET /orders/me` | `CUSTOMER` | Query: `page`, `limit`, `status?` | `{ items, meta }` |
| `GET /orders/:id` | `CUSTOMER` (owner) / `MANAGER` (store) / `ADMIN` | Param: `id` (ObjectId) | `{ order }` |
| `PATCH /orders/:id/cancel` | `CUSTOMER` (owner) | `{ reason?: string(max 300) }` | `{ order }` (only allowed when `orderStatus === 'PENDING'`) |
| `GET /manager/orders` | `MANAGER` | Query: `page`, `limit`, `orderStatus?` | `{ items, meta }` (filtered by `req.user.storeId`) |
| `PATCH /manager/orders/:id/status` | `MANAGER` (store owner) | `{ orderStatus: 'CONFIRMED' \| 'PROCESSING' \| 'READY_FOR_DELIVERY' \| 'OUT_FOR_DELIVERY' \| 'DELIVERED' \| 'CANCELLED' }` | `{ order }` (validated against state machine) |

---

## 9. Payments & Transactions (`/payments`, `/admin/transactions`)

**Provider:** Stripe Checkout Sessions. Express is the only component that talks to Stripe; the browser only receives a hosted `checkoutUrl`. Payment confirmation is driven exclusively by signature-verified Stripe webhooks.

| Method & Path | Access | Request / Payload | Response / Behavior |
| :--- | :--- | :--- | :--- |
| `POST /payments/stripe/checkout-session` | `CUSTOMER` (owner) | `{ checkoutGroupId: ObjectId }` | `{ checkoutUrl, sessionId, expiresAt }`. Validates ownership and `checkoutGroup.paymentMethod === 'STRIPE'` with status `PENDING`; reuses an open, unexpired session for the group, otherwise creates a new Stripe Checkout Session from server-calculated totals |
| `POST /payments/stripe/webhook` | Stripe (signature-verified) | Raw JSON body + `Stripe-Signature` header | Verifies the signature with `STRIPE_WEBHOOK_SECRET` against the raw request body, dedupes by Stripe event ID, applies the transitions below, returns `200` quickly (`400` on invalid signature, `500` only on transient failure so Stripe retries) |
| `GET /admin/transactions` | `ADMIN` | Query: `page`, `limit`, `method?`, `status?` | `{ items, meta }` |

**Session creation (server-side):**
- Stripe Checkout Session is created with `mode: 'payment'`, `client_reference_id = checkoutGroupId`, `metadata.checkoutGroupId` / `metadata.customerId`, line items built from the per-store order totals plus the delivery fee (server-calculated), and `success_url` / `cancel_url`:
  - `success_url`: `${CLIENT_URL}/checkout/success?groupId={CHECKOUT_GROUP_ID}&session_id={CHECKOUT_SESSION_ID}`
  - `cancel_url`: `${CLIENT_URL}/checkout/cancelled?groupId={CHECKOUT_GROUP_ID}`
- The server stores `stripeCheckoutSessionId` and `sessionExpiresAt` on the payment. The charge currency is `BDT` pending Stripe account support confirmation (see `REQUIREMENTS.md` Section 7).

**Redirects are UX only:** `/checkout/success` and `/checkout/cancelled` are Next.js pages, not API callbacks. The success page shows a "confirming payment" state by reading `GET /checkouts/:id`; it must never mark anything `PAID` from the URL or `session_id`. The cancel page simply returns the customer to the cart/checkout. On cancel, the backend may expire the open Checkout Session (`stripe.checkout.sessions.expire`), which produces the `checkout.session.expired` webhook.

**Verified webhook events:**

| Stripe event | Condition | Effect |
| :--- | :--- | :--- |
| `checkout.session.completed` | `payment_status === 'paid'` | Payment → `PAID` (store `stripePaymentIntentId`, `paidAt`); all child orders → `paymentStatus: 'PAID'`; checkout group → `CONFIRMED`; append `Transaction` (`PAYMENT`, `PAID`); clear customer cart; stock remains reserved |
| `checkout.session.completed` | `payment_status !== 'paid'` (delayed method) | No `PAID` transition; keep `PENDING` until `async_payment_succeeded` / `async_payment_failed` |
| `checkout.session.async_payment_succeeded` | Amount and reference checks pass | Same as verified paid completion |
| `checkout.session.async_payment_failed` | Payment still `PENDING` | Payment → `FAILED`; child orders → `orderStatus: 'CANCELLED'`, `paymentStatus: 'FAILED'`; group → `FAILED`; restore stock exactly once; retain cart |
| `checkout.session.expired` | Payment still `PENDING` | Payment → `EXPIRED`; child orders → `orderStatus: 'CANCELLED'`, `paymentStatus: 'CANCELLED'`; group → `FAILED`; restore stock exactly once; retain cart |
| `refund.updated` / `charge.refunded` | Refund succeeded | Reconcile refund state `REFUND_PENDING → REFUNDED` (see Refunds below) |

Before applying a paid transition, the handler verifies the session's `client_reference_id`/metadata matches the stored checkout group, `session.amount_total` equals the server-calculated `grandTotal` in minor units, and the currency matches. Late or out-of-order events that would contradict a terminal payment state are logged in `stripeWebhookEvents` as `FAILED`/`IGNORED` for manual reconciliation and never auto-revive cancelled orders.

**Retry behaviour:** A failed/expired/cancelled payment cancels the checkout group and its orders, restores reserved stock exactly once and keeps the cart. Retrying checkout creates a **new** checkout group, orders, payment and Stripe Checkout Session; the old session ID is never reused.

**Refunds (API endpoint pending design):** Stripe refunds are issued against `payments.stripePaymentIntentId`. The documented lifecycle is `PAID → REFUND_PENDING → REFUNDED` (or `FAILED` if Stripe rejects the refund), with a `Transaction` (`type: 'REFUND'`) audit record and webhook reconciliation. No admin refund endpoint or partial-refund rule for one store order inside a paid multi-store group is specified yet (see `REQUIREMENTS.md` Section 7, pending item 4).

---

## 10. Admin Management (`/admin`)

| Method & Path | Access | Request / Query DTO (Zod) | Response `data` |
| :--- | :--- | :--- | :--- |
| `GET /admin/users` | `ADMIN` | Query: `page`, `limit`, `role?`, `search?`, `isActive?` | `{ items, meta }` |
| `PATCH /admin/users/:id/status` | `ADMIN` | `{ isActive: boolean }` | `{ user }` |
| `POST /admin/managers` | `ADMIN` | `{ userId?: ObjectId, name?, email?, password?, storeId: ObjectId }` | Promotes existing user or creates new `MANAGER` assigned to `storeId` |
| `GET /admin/stores` | `ADMIN` | Query: `page`, `limit`, `status?`, `search?` | `{ items, meta }` |
| `POST /admin/stores` | `ADMIN` | `{ name, description?, address, phone?, imageUrl?, managerId?, status? }` | `{ store }` |
| `PATCH /admin/stores/:id` | `ADMIN` | Partial store fields + `status` | `{ store }` |
| `GET /admin/orders` | `ADMIN` | Query: `page`, `limit`, `orderStatus?`, `storeId?` | `{ items, meta }` |

---

## 11. Dashboards (MongoDB Aggregations) (`/dashboards`)

| Method & Path | Access | Query DTO | Response `data` |
| :--- | :--- | :--- | :--- |
| `GET /dashboards/admin` | `ADMIN` | `days?` (`7 \| 30 \| 90`, default `30`) | `{ kpis: { totalUsers, usersByRole, activeStores, totalProducts, ordersByStatus, verifiedRevenue }, revenueSeries, recentTransactions, topProducts }` |
| `GET /dashboards/manager` | `MANAGER` | `days?` (`7 \| 30 \| 90`, default `30`) | `{ kpis: { totalProducts, inStockCount, lowStockCount, outOfStockCount, ordersByStatus, storeRevenue }, topProducts, recentOrders }` |
| `GET /dashboards/customer` | `CUSTOMER` | None | `{ orderCountsByStatus, recentOrders }` |

---

## 12. Gemini AI (`/ai`)

| Method & Path | Access | Request DTO (Zod) | Response `data` |
| :--- | :--- | :--- | :--- |
| `POST /ai/chat` | Authenticated | `{ message: string(1..500), history?: Array<{ role: 'user' \| 'model', text: string }> }` | `{ reply: string, recommendedProducts: ProductSummary[] }` |
| `POST /ai/recommendations` | Authenticated | `{ query?: string, categoryId?: ObjectId, budgetMax?: number, limit?: int(1..8) }` | `{ products: ProductSummary[], rationale: string }` |
