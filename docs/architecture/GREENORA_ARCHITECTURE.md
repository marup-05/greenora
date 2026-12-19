# Greenora — Technical Architecture Blueprint

**Status:** Finalized & Synchronized with Requirements  
**Stack:** Next.js App Router + TypeScript (`client/`), Express + TypeScript (`server/`), MongoDB Atlas  
**Related Docs:** [REQUIREMENTS.md](../requirements/REQUIREMENTS.md) | [DATABASE.md](../database/DATABASE.md) | [API.md](../api/API.md) | [WORKFLOWS.md](../workflows/WORKFLOWS.md)  
**Deadline:** 96 hours

## 1. Architecture decisions

| Area | Decision |
|---|---|
| Repository | One monorepo |
| Frontend | Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui |
| Backend | Separate Express + TypeScript REST API |
| Database | MongoDB Atlas (Mongoose ODM) |
| Authentication | **Custom JWT** (short-lived Access Token + rotating Refresh Token in HTTP-only cookies, proxied via Next.js `/api/v1/*` rewrites for same-origin security). Do not implement Better Auth alongside it. |
| Roles | `ADMIN`, `MANAGER` (Store Manager / Vendor), `CUSTOMER` |
| Manager onboarding | Admin creates/promotes manager and assigns a store |
| Cart | Multi-store cart; checkout creates one child order per store under one checkout group |
| Cancellation | Customer may cancel only `PENDING` orders |
| Images | Actual file input → client multipart upload → Express validates → ImgBB upload → save returned URL in MongoDB |
| Payments | COD and Stripe Checkout (hosted Checkout Sessions created server-side, test mode first); payment confirmation only via signature-verified webhooks |
| AI | Gemini called only from backend; recommendations grounded in live MongoDB catalogue records |
| Animation | One library: Motion (`motion/react`) |

**Auth & Proxy Note:** Routing `/api/v1/*` through Next.js `rewrites` keeps auth cookies first-party (`SameSite=Lax; HttpOnly; Secure`) across Next.js SSR, middleware, and Express API calls. See [REQUIREMENTS.md](../requirements/REQUIREMENTS.md) Section 4 and [WORKFLOWS.md](../workflows/WORKFLOWS.md) Section 1.

## 2. System architecture

```mermaid
flowchart TB
    U[Browser / Customer / Manager / Admin]
    C[Next.js Client]
    API[Express REST API]
    AUTH[Authentication / RBAC]
    DB[(MongoDB Atlas)]
    IMG[ImgBB]
    STR[Stripe Checkout]
    GEM[Google Gemini]
    MAIL[SMTP / Email Provider]

    U --> C
    C -->|HTTPS JSON / multipart| API
    API --> AUTH
    AUTH --> DB
    API --> DB
    API -->|server-side upload| IMG
    API -->|create Checkout Session / refunds| STR
    API -->|catalogue-grounded prompt| GEM
    API -->|password reset email| MAIL
    STR -->|signed webhook events| API
```

- Browser never receives MongoDB, ImgBB, Gemini, or Stripe secret keys (including the webhook signing secret).
- Next.js is the presentation layer; Express owns business rules and database access.
- All protected operations are re-authorized by Express, even if the frontend hides a page.

## 3. Monorepo structure

```text
greenora/
├── client/
│   ├── public/
│   └── src/
│       ├── app/
│       │   ├── (public)/              # home, shop, login, register
│       │   ├── product/[productId]/   # protected product details
│       │   ├── (customer)/            # cart, checkout, my-orders, profile
│       │   ├── (manager)/             # manager dashboard and store tools
│       │   └── (admin)/               # admin dashboard and management
│       ├── components/
│       ├── features/
│       │   ├── auth/
│       │   ├── products/
│       │   ├── cart/
│       │   ├── orders/
│       │   └── dashboards/
│       ├── lib/
│       ├── services/                  # typed API client
│       ├── hooks/
│       └── types/
│
├── server/
│   └── src/
│       ├── config/                    # env, database, integrations
│       ├── modules/
│       │   ├── auth/
│       │   ├── users/
│       │   ├── stores/
│       │   ├── categories/
│       │   ├── products/
│       │   ├── uploads/
│       │   ├── carts/
│       │   ├── checkouts/
│       │   ├── orders/
│       │   ├── payments/
│       │   ├── transactions/
│       │   ├── dashboards/
│       │   └── ai/
│       ├── middlewares/
│       ├── utils/
│       ├── app.ts
│       └── index.ts
│
├── docs/
│   ├── requirements/REQUIREMENTS.md
│   ├── architecture/GREENORA_ARCHITECTURE.md
│   ├── database/DATABASE.md
│   ├── api/API.md
│   └── workflows/WORKFLOWS.md
├── .gitignore
└── README.md
```

Keep modules small and consistent: `*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.validation.ts`, and model/schema files only where needed. Avoid creating empty folders or abstraction layers without a use.

## 4. Database model

Use MongoDB collections below. Store references as MongoDB ObjectIds. Add `createdAt` and `updatedAt` where appropriate.

### users
- `_id`
- `name`, `email` (unique, normalized), `image`
- `role`: `ADMIN | MANAGER | CUSTOMER`
- `isActive`
- `storeId` (nullable; assigned manager's store)
- Auth-provider/session fields required by the selected auth implementation

### stores
- `_id`, `name`, `description`, `address`, `imageUrl`
- `managerId` (nullable until assigned)
- `status`: `PENDING | ACTIVE | INACTIVE`
- timestamps

### categories
- `_id`, `name`, `slug` (unique), `description`, `imageUrl`, `isActive`
- timestamps

### products
- `_id`, `name`, `slug`, `description`, `tags[]`
- `categoryId`, `storeId`
- `imageUrl`
- `price`, `discountPercent`, `unit`
- `stock`, `lowStockThreshold`, `isActive`
- timestamps

### carts
- `_id`, `customerId` (unique)
- `items[]`: `{ productId, storeId, quantity, unitPriceSnapshot }`
- `updatedAt`

Revalidate current product price, discount, availability, and stock on the server at checkout. Do not trust cart snapshots for final totals.

### checkoutGroups
- `_id`, `customerId`
- `orderIds[]`
- `paymentMethod`: `COD | STRIPE`
- `paymentId` (nullable)
- `deliveryFee`, `status`, `grandTotal`, `currency`
- `deliveryInfo`: `{ name, phone, address }`
- timestamps

### orders
- `_id`, `checkoutGroupId`, `customerId`, `storeId`
- `items[]`: `{ productId, productNameSnapshot, imageUrlSnapshot, unitSnapshot, unitPrice, discountPercent, quantity, lineTotal }`
- `subtotal`, `discountTotal`, `total`
- `orderStatus`: `PENDING | CONFIRMED | PROCESSING | READY_FOR_DELIVERY | OUT_FOR_DELIVERY | DELIVERED | CANCELLED`
- `paymentStatus`: `UNPAID | PENDING | PAID | FAILED | CANCELLED | REFUND_PENDING | REFUNDED`
- `deliveryInfo`
- timestamps

Snapshot product name/price/image in the order so historical orders remain readable after product edits.

### payments
- `_id`, `checkoutGroupId`, `customerId`
- `method`: `COD | STRIPE`
- `transactionId` (internal server reference, unique)
- `stripeCheckoutSessionId` (nullable; unique partial; one Checkout Session per payment attempt)
- `stripePaymentIntentId` (nullable; unique partial; set on verified completion)
- `sessionExpiresAt`, `paidAt`, `failureReason`, `stripeEventId` (last applied event)
- `amount`, `currency`
- `status`: `PENDING | PAID | FAILED | CANCELLED | EXPIRED | REFUND_PENDING | REFUNDED`
- timestamps

### stripeWebhookEvents
- `_id`, `eventId` (unique Stripe event ID), `type`
- `status`: `PROCESSED | IGNORED | FAILED`
- `checkoutGroupId` (nullable), `processedAt`, `failureReason`
- timestamps

Idempotency ledger for Stripe webhooks: an event ID can only be recorded once, so retried or duplicate deliveries are acknowledged without re-applying state changes.

### transactions
- `_id`, `paymentId`, `checkoutGroupId`, `transactionId`
- `method`: `COD | STRIPE`, `type`: `PAYMENT | REFUND`
- `stripeObjectId` (nullable; Stripe session, PaymentIntent or Refund ID)
- `amount`, `status`, `createdAt`

A transaction is an auditable payment record; avoid storing sensitive card data (Stripe handles card data, never Greenora).

## 5. Entity relationship diagram

```mermaid
erDiagram
    USERS ||--o| STORES : manages
    USERS ||--o{ CARTS : owns
    USERS ||--o{ CHECKOUT_GROUPS : places
    USERS ||--o{ ORDERS : receives
    STORES ||--o{ PRODUCTS : lists
    STORES ||--o{ ORDERS : fulfills
    CATEGORIES ||--o{ PRODUCTS : classifies
    CHECKOUT_GROUPS ||--|{ ORDERS : splits_into
    CHECKOUT_GROUPS ||--o| PAYMENTS : paid_by
    PAYMENTS ||--o{ TRANSACTIONS : records
    CARTS }o--o{ PRODUCTS : contains
```

## 6. Critical workflows

### Protected product details

```mermaid
flowchart TD
    A[Guest opens /product/id] --> B{Authenticated?}
    B -->|No| C[Redirect to /login?redirect=/product/id]
    C --> D[Login succeeds]
    D --> E[Validate redirect is same-site]
    E --> F[Return to intended product]
    B -->|Yes| G[Fetch protected product API]
    F --> G
    G --> H[Express verifies session and returns product]
```

The `redirect` parameter must be validated to prevent open-redirect vulnerabilities. Express product-detail endpoint must require authentication.

### Multi-store checkout and stock

```mermaid
flowchart TD
    A[Customer submits checkout] --> B[Load cart from database]
    B --> C[Recheck product active, price, discount and stock]
    C --> D{All items valid?}
    D -->|No| E[Return item-level errors; do not charge]
    D -->|Yes| F[Group items by storeId]
    F --> G[Create checkout group and per-store pending orders]
    G --> H{Payment method}
    H -->|COD| I[Set COD payment state; clear cart after successful creation]
    H -->|Stripe| J[Create pending payment + Stripe Checkout Session]
    J --> K[Redirect customer to Stripe-hosted Checkout]
    K --> L[Signed webhook event received]
    L --> M{Signature, event ID and amount verified?}
    M -->|No| N[Reject event; log; reconcile manually]
    M -->|Yes| O{Event outcome}
    O -->|Completed / async paid| P[Mark payment and orders paid; group confirmed]
    P --> Q[Clear cart]
    O -->|Async failed / expired| R[Mark payment failed or expired; cancel orders]
    R --> S[Restore reserved stock exactly once; keep cart for retry]
```

**Stock policy to implement:** reserve/decrement stock atomically when the order group is created; restore stock exactly once if a pending COD order is cancelled or a Stripe payment definitively fails or expires; never restore on a verified success. For Stripe, payment state changes only through signature-verified webhooks, processed idempotently by Stripe event ID with guarded conditional transitions, and reconciled for late or duplicate events (see [WORKFLOWS.md](../workflows/WORKFLOWS.md) Section 7). Use MongoDB transactions if Atlas deployment supports the required replica-set transaction behavior; otherwise use guarded atomic updates and compensating stock restoration.

### Order state machine

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED
    PENDING --> CANCELLED
    CONFIRMED --> PROCESSING
    PROCESSING --> READY_FOR_DELIVERY
    READY_FOR_DELIVERY --> OUT_FOR_DELIVERY
    OUT_FOR_DELIVERY --> DELIVERED
    CANCELLED --> [*]
    DELIVERED --> [*]
```

Only the customer who owns a `PENDING` order can cancel it. Manager status changes must be validated against allowed transitions and scoped to the manager's `storeId`. Payment status is changed only by signature-verified Stripe webhooks (or the documented COD/refund rules), never by the browser's success or cancel redirect.

## 7. API outline

Base URL: `/api/v1` (see [API.md](../api/API.md) for full DTOs, Zod validation rules, and error envelopes).

| Module | Method + endpoint | Access |
|---|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/google`, `/auth/refresh`, `/auth/logout` | Public / self |
| Auth | `GET /auth/me` | Authenticated |
| Auth | `POST /auth/forgot-password`, `/auth/reset-password` | Public / token |
| Products | `GET /products` | Public |
| Products | `GET /products/:id` | Authenticated |
| Products | `POST /products` | Manager |
| Products | `PATCH /products/:id`, `DELETE /products/:id` | Owning manager / Admin |
| Uploads | `POST /uploads/image` | Authenticated (`MANAGER`, `ADMIN`, `CUSTOMER` avatar) |
| Stores | `GET /stores`, `GET /stores/:id` | Public |
| Stores | `GET /manager/store`, `PATCH /manager/store` | Assigned manager |
| Categories | `GET /categories` | Public |
| Categories | `POST /admin/categories`, `PATCH /admin/categories/:id`, `DELETE /admin/categories/:id` | Admin |
| Cart | `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:productId`, `DELETE /cart/items/:productId`, `DELETE /cart` | Customer |
| Checkout | `POST /checkouts`, `GET /checkouts/:id` | Customer (owner) |
| Orders | `GET /orders/me`, `GET /orders/:id`, `PATCH /orders/:id/cancel` | Owner |
| Orders | `GET /manager/orders`, `PATCH /manager/orders/:id/status` | Assigned manager |
| Orders | `GET /admin/orders` | Admin |
| Payments | `POST /payments/stripe/checkout-session` | Customer (owner) |
| Payments | `POST /payments/stripe/webhook` | Stripe (raw body + signature verified) |
| Admin | `GET /admin/users`, `PATCH /admin/users/:id/status`, `POST /admin/managers` | Admin |
| Admin | `GET /admin/stores`, `POST /admin/stores`, `PATCH /admin/stores/:id` | Admin |
| Transactions | `GET /admin/transactions` | Admin |
| Dashboards | `GET /dashboards/admin`, `/manager`, `/customer` | Matching role |
| AI | `POST /ai/chat`, `POST /ai/recommendations` | Authenticated |

All list endpoints that can grow should support server pagination. Enforce role and ownership in the service/controller, not only in the UI.

### Shop query contract

`GET /api/v1/products?page=1&limit=12&search=rice&categoryId=...&storeId=...&minPrice=10&maxPrice=100&inStock=true&sort=price_asc`

Response metadata:
- `items`
- `totalItems`
- `totalPages`
- `currentPage`
- `hasNextPage`
- `hasPrevPage`

Validate and cap `limit` (for example, maximum 50). Combine filters in one MongoDB query and use indexes for common filter/sort combinations. Avoid unbounded regex; use normalized fields or text search strategy appropriate to the chosen schema.

## 8. Dashboard aggregation scope

### Admin
- User counts grouped by role and active status
- Store and product counts
- Orders grouped by order status
- Successful payment revenue (count only webhook-verified `PAID` payments)
- Recent transactions and top-selling products/categories if time permits

### Store Manager
- Product count, available, low stock, out of stock
- Store orders grouped by status
- Store sales from verified paid orders/payments
- Top-selling products

Always `$match` the manager's assigned `storeId` before aggregating store-specific records. Never accept a manager-supplied storeId as authorization.

### Customer
Customer dashboard may use indexed queries for their own order counts and recent orders; aggregation is optional unless useful.

## 9. Image upload contract

1. Browser uses `<input type="file" accept="image/*">`.
2. Client sends `multipart/form-data` to `POST /api/v1/uploads/image`.
3. Express checks authenticated role, MIME type, file signature where feasible, and size limit.
4. Express uploads bytes to ImgBB using a server-only API key.
5. API returns `{ imageUrl }`; client submits that URL as part of the product/store/category/profile mutation.
6. MongoDB stores only the returned URL and any required metadata.

Set a practical upload limit (e.g. 5 MB) and handle ImgBB errors. Do not trust client-provided MIME type alone.

## 10. Environment variable plan

### client (`client/.env.local`)
- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_SITE_URL`

### server (`server/.env`)
- `NODE_ENV`
- `PORT`
- `CLIENT_URL`
- `SERVER_URL`
- `MONGODB_URI`
- Auth secrets / Google OAuth credentials required by chosen auth implementation
- `IMGBB_API_KEY`
- `GEMINI_API_KEY`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- SMTP/email provider credentials

Never prefix secrets with `NEXT_PUBLIC_`. Commit `.env.example` with placeholder values only; never commit real `.env`. Stripe keys stay server-side only (no `NEXT_PUBLIC_STRIPE_*` variable is needed because the backend creates Checkout Sessions and returns the hosted `checkoutUrl`). The Stripe webhook route must be mounted with raw-body parsing before the global JSON parser. Use test-mode keys first; the charge currency is BDT pending confirmation of Stripe account support (see [REQUIREMENTS.md](../requirements/REQUIREMENTS.md) Section 7).

## 11. Security and reliability checklist

- [ ] Express validates every request with schemas.
- [ ] Role and ownership checks are enforced server-side.
- [ ] Product details API requires authentication.
- [ ] Redirect URL is same-origin validated.
- [ ] Server calculates prices, discounts, delivery totals and payment amount.
- [ ] Stock updates are atomic and protected from overselling.
- [ ] Stripe webhook signature is verified against the raw request body before any state change.
- [ ] Stripe webhook events are processed idempotently by event ID.
- [ ] Payment success is confirmed only by verified webhook events, never by the success/cancel redirect.
- [ ] Stripe secret key and webhook signing secret stay server-side.
- [ ] ImgBB/Gemini/SMTP secrets stay server-side.
- [ ] Upload file type and size are validated.
- [ ] CORS allows only configured client origins with credentials as needed.
- [ ] Password reset tokens are hashed, expiring, single-use.
- [ ] Rate limit auth, upload and AI endpoints.
- [ ] Production errors do not expose stack traces or secrets.
- [ ] MongoDB indexes are created for unique email/slug and common filters.

## 12. 96-hour implementation order

1. **Hours 0–8:** Freeze architecture, repo setup, env examples, Mongo connection, auth proof-of-concept.
2. **Hours 8–20:** RBAC, users, manager/store assignment, categories.
3. **Hours 20–36:** Products, ImgBB, advanced search/filter/sort/pagination, protected details.
4. **Hours 36–52:** Cart, multi-store checkout, stock consistency, order workflows.
5. **Hours 52–64:** COD, Stripe Checkout Sessions (test mode), webhook signature verification and idempotency, refunds, transaction history.
6. **Hours 64–74:** Admin/Manager/Customer dashboards and aggregation.
7. **Hours 74–82:** Gemini catalogue-grounded assistant and email reset.
8. **Hours 82–92:** UI, responsive layouts, Motion, loading/empty/error states, tests.
9. **Hours 92–96:** Deploy, smoke test, README, demo accounts, submission.

If time slips, preserve auth/RBAC, catalogue challenge requirements, orders, payment verification, core dashboards, deployment. Defer optional AI memory and extra charts.

## 13. Implementation gates & documented assumptions

1. **Auth implementation (Locked):** Custom JWT (short-lived access + rotating refresh tokens in HTTP-only, `SameSite=Lax` cookies via Next.js `/api/v1/*` proxy). Do not build Better Auth alongside it.
2. **Google OAuth:** Requires configured Google OAuth client (`GOOGLE_CLIENT_ID`) and authorized origins/callbacks.
3. **Email reset:** Requires SMTP/Resend credentials; if unavailable near deadline, document sandbox token limitation clearly.
4. **Stripe:** Test-mode secret key, webhook signing secret, and a publicly reachable HTTPS webhook endpoint (or Stripe CLI forwarding in local development) are required for realistic end-to-end testing. The webhook route must receive the raw request body.
5. **Mongo transactions:** Confirm Atlas cluster supports transactions before relying on multi-document transactions (fallback: guarded atomic updates + compensating stock restoration).
6. **ImgBB/Gemini:** Require API keys; add graceful error states if unavailable.
7. **Assumptions requiring confirmation:** Delivery fee scope (flat per `checkoutGroup`) and customer cancellation of `PENDING` orders already `PAID` via Stripe (`REFUND_PENDING` vs. blocked). See [REQUIREMENTS.md](../requirements/REQUIREMENTS.md) Section 7.
8. **Stripe charge currency (Pending):** BDT must be enabled on the target Stripe account; otherwise the charge currency and conversion rule must be decided (see [REQUIREMENTS.md](../requirements/REQUIREMENTS.md) Section 7, Remaining Confirmations item 3).
9. **Refund execution API (Pending):** Stripe refund state transitions are specified, but no admin refund endpoint or partial-refund rule for paid multi-store groups exists yet (see [REQUIREMENTS.md](../requirements/REQUIREMENTS.md) Section 7, Remaining Confirmations item 4).

## 14. Build rules for coding agents

- Read `docs/requirements/REQUIREMENTS.md` and this architecture document before implementation.
- Work on one bounded milestone per task.
- Do not change unrelated files, dependencies, configs, or project structure without approval.
- Do not install packages without reporting the package and reason first.
- Do not invent credentials or claim integrations work without testing.
- After each task, report exact changed files, commands/tests run, results, and unfinished work.
- Never use hardcoded demo statistics or fake payment success in production paths.
