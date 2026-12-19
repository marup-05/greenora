# Greenora – Smart Grocery Marketplace: Requirements Specification

**Document Status:** Finalized & Synchronized with Architecture  
**Target Timeline:** 96-Hour Delivery Window  
**Locked Stack:** Next.js (App Router) + TypeScript Client (`client/`) | Separate Express + TypeScript Server (`server/`) | MongoDB Atlas  
**Related Docs:** [GREENORA_ARCHITECTURE.md](../architecture/GREENORA_ARCHITECTURE.md) | [DATABASE.md](../database/DATABASE.md) | [API.md](../api/API.md) | [WORKFLOWS.md](../workflows/WORKFLOWS.md)  
**Scope:** Functional, Non-Functional, Challenge, Security, and Submission Requirements

---

## 1. Executive Summary & Constraints

**Greenora** is a multi-role smart grocery marketplace supporting **`ADMIN`**, **`MANAGER`** (Store Manager / Vendor), and **`CUSTOMER`** workflows, featuring protected product details, multi-store cart with per-store order splitting, dual payment processing (COD & Stripe Checkout), backend-proxied ImgBB media uploads, MongoDB aggregation-powered analytics, and a Gemini AI assistant grounded in the live product catalogue.

### Delivery Constraint (96-Hour Deadline)
- All architecture, implementation, testing, and deployment must fit within **96 hours**.
- Scope must prioritize the critical path (Auth & RBAC → Catalogue, Search/Filter/Pagination & ImgBB → Multi-Store Cart, Split Checkout & Payments → Dashboards & Aggregations → Gemini AI → UI Polish & Deployment).
- Over-engineering must be avoided; implementation follows the synchronized architecture, database, API, and workflow specifications.

---

## 2. User Roles & Access Control (RBAC)

Canonical system roles are **`CUSTOMER`**, **`MANAGER`** (Store Manager / Vendor), and **`ADMIN`**.

| Role | Access Scope | Core Responsibilities |
| :--- | :--- | :--- |
| **Guest (Unauthenticated)** | Public Home, Public Shop, Auth pages | Browse Home & Shop; redirected to Login when accessing Product Details, returning to the intended product after login. |
| **`CUSTOMER`** | Public pages + Protected Customer routes | View Product Details, manage multi-store Cart, Checkout (COD / Stripe), view Orders, cancel `PENDING` Orders, use Gemini AI chatbot. |
| **`MANAGER`** | Store Manager dashboard & APIs | Manage assigned Store profile, Products, Inventory/stock levels, and Store Orders. |
| **`ADMIN`** | Admin dashboard & platform APIs | Manage Users, create/promote Managers & assign Stores, manage Categories, Transactions, Orders, and platform-wide dynamic statistics. |

- **RBAC Enforcement:** Role checks must be enforced on both frontend route guards and backend API middleware/handlers.

---

## 3. Requirement Classification

### 3.1 Mandatory Requirements

#### A. Routing & Page Access
1. **Public Home Page:** Accessible without authentication; includes a **3-slide hero section**, featured/curated sections, and navigation to Shop.
2. **Public Shop Page:** Accessible without authentication; displays product catalogue with search, filtering, sorting, and pagination.
3. **Protected Product Details Page:**
   - Requires authentication.
   - Unauthenticated guests attempting to view Product Details must be redirected to the Login page.
   - Upon successful login, the user must be automatically redirected back to the intended Product Details page (`redirect` / `returnUrl` preservation).

#### B. Authentication & Account Management
1. **Email & Password Authentication:** Registration and login with secure password hashing and validation.
2. **Google Login:** OAuth login integration for seamless customer onboarding.
3. **Forgot Password:** Real email-based password reset workflow (via SMTP/email provider) if feasible within the 96-hour window, with secure expiring reset tokens.
4. **Role-Based Access Control (RBAC):** Distinct permissions for Admin, Store Manager, and Customer.

#### C. Customer Workflows
1. **Multi-Store Shopping Cart:** Add, update quantity, and remove items across **multiple stores** simultaneously, validating against available inventory.
2. **Split Checkout:** Collect delivery details, group cart items by store, and split checkout into **per-store orders** (each with its own subtotal, status, and Store Manager scope) linked under a shared checkout/payment reference.
3. **Payment Methods:**
   - **Cash on Delivery (COD):** Create per-store orders directly with `pending` status and COD payment state.
   - **Stripe Checkout:** Create a unified Stripe Checkout Session from the Express backend for the whole checkout group (test mode credentials first), redirect the customer to the Stripe-hosted payment page, and confirm payment **only** through signature-verified server-side webhook events across the split orders. Success and cancel redirects are UX only and must never be trusted as payment confirmation.
4. **Orders & Cancellation:** View order history and per-store order details; customers may cancel **`pending` orders only** (restoring product stock upon cancellation).

#### D. Store Manager Workflows
1. **Store Management:** Manage assigned store details/profile and operational status (Store Managers are **created or promoted and assigned to stores by Admin**—no self-registration).
2. **Product Management:** Create, read, update, and delete/toggle store products with image uploads.
3. **Inventory Management:** Track and update product stock quantities; reflect out-of-stock/low-stock states.
4. **Order Management:** View orders belonging to the manager's assigned store and update fulfillment statuses.

#### E. Admin Workflows
1. **User & Manager Management:** View users, manage account statuses, and **create or promote Store Managers and assign them to stores**.
2. **Store Management:** Create, review, approve, and manage stores.
3. **Category Management:** Create, update, and manage product categories (including category images).
4. **Transaction Management:** Monitor payment transactions across COD and Stripe (including multi-store checkout references).
5. **Admin Dashboard:** View dynamic platform-wide KPIs and analytics.

#### F. Catalogue Discovery
1. **Product Search:** Keyword search across product names/descriptions/tags.
2. **Sorting:** Sort products (e.g., price ascending/descending, newest, popularity/relevance).
3. *(Advanced Filtering and Backend Pagination are classified under Challenge Requirements in Section 3.2.)*

#### G. AI Assistant (Gemini AI)
1. **Gemini AI Chatbot:** Interactive assistant accessible to users for shopping help and product discovery.
2. **Catalogue-Based Recommendations:** Responses and product recommendations must be grounded in actual MongoDB catalogue data (no fabricated products, prices, or stock).
3. **Key Protection:** Gemini API key must remain strictly server-side.

#### H. Media Upload Pipeline (ImgBB)
1. **File Input:** Accept actual image files via HTML file inputs (`multipart/form-data`), not raw URL text-only inputs.
2. **Backend Proxy Upload:** Frontend sends image files to the Greenora backend; the backend uploads them to ImgBB.
3. **Persistence:** Save the returned ImgBB image URL(s) in MongoDB.
4. **Secret Protection:** ImgBB API key must **never** be exposed to the client/browser.

#### I. UI/UX, Motion & Error Handling
1. **Responsive UI:** Fully usable across mobile, tablet, and desktop viewports.
2. **3-Slide Hero:** Interactive 3-slide hero carousel/banner on the Home page.
3. **Motion Animations:** Smooth page/component transitions and micro-interactions.
4. **Loading & Skeletons:** Skeleton loaders for async data (product grids, details, dashboards) and loading indicators on actions.
5. **Empty States:** Clear, actionable empty states for empty cart, no search/filter results, and no orders/products.
6. **Validation & Error Handling:** Client-side and server-side input validation, structured API error responses, and user-friendly error feedback.

#### J. Deployment, Security & Submission
1. **Security:**
   - All secrets (`MONGODB_URI`, Auth secrets, Google OAuth, Stripe, Gemini API key, ImgBB API key, SMTP credentials) stored strictly in environment variables—**never hardcode secrets** in source code.
   - Use **Stripe test mode and sandbox/test credentials first** for all third-party integrations (Stripe, Google OAuth, ImgBB, Gemini AI, email reset).
   - Server-side price, discount, and order total calculation (never trust client-submitted totals).
   - Input sanitization, strict CORS configuration between Next.js client and Express server, and protected API route authorization.
2. **Deployment:**
   - Live deployed Next.js App Router client and separate Express + TypeScript server connected to **MongoDB Atlas**.
   - Configured production redirect URLs for Google OAuth and Stripe Checkout (`success_url`, `cancel_url`), plus a publicly reachable HTTPS Stripe webhook endpoint.
3. **Submission:**
   - Live application URL, source repository, setup/README documentation, and role demo credentials delivered within the 96-hour deadline.

---

### 3.2 Challenge Requirements

1. **Authentication Architecture Evaluation: Better Auth vs. Custom JWT**
   - Evaluate and document the trade-offs between **Better Auth** and **Custom JWT** (see Section 4) and select the optimal approach for the 96-hour window.
2. **Advanced Filtering (Backend-Driven)**
   - Multi-criteria backend filtering on the Shop catalogue (combining e.g., category, price range `minPrice`/`maxPrice`, store, availability/in-stock status, and search query simultaneously via MongoDB query filters).
3. **MongoDB Aggregation for Dynamic Dashboard Statistics**
   - Use MongoDB Aggregation Pipelines (`$match`, `$group`, `$lookup`, `$sort`, `$facet`, date grouping, etc.) to dynamically compute real-time Admin and Store Manager dashboard metrics (e.g., total revenue, order counts by status, top-selling products/categories, time-series sales trends). Static/hardcoded stats are not acceptable.
4. **Backend Pagination**
   - Server-side pagination (`page`, `limit`, `skip`) returning paginated items alongside metadata (`totalItems`, `totalPages`, `currentPage`, `hasNextPage`, `hasPrevPage`), integrated seamlessly with search, advanced filtering, and sorting.

---

### 3.3 Optional Requirements (96-Hour Time Permitting)

*No unrequested features are invented. Optional items are strictly limited to polish/enhancements of existing mandatory features if schedule buffer permits:*
1. Enhanced Motion micro-interactions (e.g., shared layout transitions, animated cart badge).
2. Extended Gemini AI conversational memory within a session or quick-prompt chips.
3. Additional MongoDB aggregation chart breakdowns (e.g., daily vs. monthly revenue toggle) beyond core KPI cards.

---

## 4. Challenge Evaluation: Better Auth vs. Custom JWT

Evaluated specifically for the locked architecture: **Next.js App Router + TypeScript (`client/`)** communicating with a **separate Express + TypeScript REST API (`server/`)** backed by **MongoDB Atlas (Mongoose)**.

| Criteria | Better Auth (`better-auth/node` on Express) | Custom JWT (Access + Refresh in HTTP-Only Cookies) |
| :--- | :--- | :--- |
| **Setup & Adapter Fit** | Requires mounting `toNodeHandler(auth)` on Express and using Better Auth's native `mongodb` driver adapter alongside Mongoose. | 100% native to Express + TypeScript + Mongoose; zero adapter mismatch or dual-driver connection management. |
| **Next.js App Router + Separate Express** | Cross-origin deployments (e.g., Vercel + Render) risk third-party cookie blocking (`SameSite=None`) and SSR `cookies()` forwarding issues unless `/api/auth/*` is proxied through Next.js. | Cleanly pairs with a Next.js `/api/v1/*` rewrite proxy (making cookies same-origin `SameSite=Lax; HttpOnly; Secure`) or explicit Bearer/cookie verification in Next.js middleware + Express. |
| **Google OAuth** | Built-in provider support, but callback URLs and origin trust (`trustedOrigins`) must be carefully aligned across proxy/express origins. | Explicit OAuth2 / Google ID token verification (`google-auth-library`) on Express; simple user upsert/link by normalized email. |
| **Forgot Password** | Built-in reset hooks, though email transport still requires custom SMTP/Resend wiring. | Explicit `passwordResetTokens` collection (SHA-256 hashed single-use token + TTL index) + Nodemailer/Resend service. |
| **RBAC (`CUSTOMER`, `MANAGER`, `ADMIN`) & `storeId`** | Requires custom user field plugins and session type augmentation. | Trivial: `role` and `storeId` live directly on the Mongoose `User` model and JWT payload, checked by Express RBAC middleware. |
| **96-Hour Debugging Risk** | **Medium–High:** ESM/CJS, adapter version quirks, or cross-origin cookie issues can consume critical hours. | **Low:** Standard `bcryptjs` + `jsonwebtoken` + Zod validation is deterministic and fast to debug. |

**Finalized Decision:** **Custom JWT (short-lived Access Token + rotating Refresh Token in HTTP-only cookies, routed through a Next.js same-origin API proxy)** is selected as the most practical, lowest-risk authentication strategy for the 96-hour deadline. *(Do not implement both Better Auth and Custom JWT.)*

---

## 5. Non-Functional Requirements

- **Performance:** Backend pagination and indexed MongoDB fields (`categoryId`, `storeId`, `price`, `createdAt`, normalized/text search) to keep Shop queries fast.
- **Reliability:** Graceful fallback messages if Gemini AI, SMTP, or ImgBB experiences transient timeouts.
- **Maintainability:** Clean modular separation (`*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.validation.ts`, `*.model.ts`).
- **Security:** Never expose `.env` files, API keys (ImgBB, Gemini, Stripe, JWT secrets, SMTP), or internal stack traces in production responses.

---

## 6. Key Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **96-Hour Time Crunch** | Incomplete challenge or AI features | Follow phased build order; use Custom JWT to avoid auth adapter delays; defer Optional items. |
| **Cross-Origin Cookie / SSR Session Drift** | Protected routes or Express API fail in production | Proxy `/api/v1/*` through Next.js `rewrites` so auth cookies remain first-party (`SameSite=Lax`), and configure strict CORS for direct calls. |
| **Multi-Store Split Checkout & Stripe** | Payment succeeds while one store order fails or is cancelled | Reserve stock atomically at checkout creation; create one Stripe Checkout Session per checkout group; confirm payment only from signature-verified webhooks; use idempotent payment transitions (see `WORKFLOWS.md`). |
| **Real Email Reset Setup Delays** | Forgot password blocked by SMTP/provider limits | Wire Nodemailer/Resend with env vars; if sandbox SMTP fails near deadline, surface clear token/dev fallback only in non-production with documented limitation. |
| **Gemini AI Hallucinations** | Recommending non-existent products | Query live MongoDB `products` first and inject bounded catalogue context into the Gemini prompt; validate cited product IDs server-side. |
| **ImgBB Upload Latency / Limits** | Slow product creation or failed uploads | Validate file type/size (max 5 MB, image MIME/magic bytes) on client and Express before proxying to ImgBB. |

---

## 7. Locked Decisions & Remaining Confirmations

### Locked Decisions
1. **Stack:** Next.js App Router + TypeScript (`client/`), separate Express + TypeScript (`server/`), MongoDB Atlas.
2. **Authentication:** Custom JWT (Access + Refresh tokens in HTTP-only cookies via Next.js same-origin proxy).
3. **Canonical Roles:** `CUSTOMER`, `MANAGER` (Store Manager / Vendor), `ADMIN`.
4. **Multi-Store Cart:** Allowed across multiple stores; checkout splits into per-store child `orders` under one `checkoutGroup`.
5. **Customer Cancellation:** Allowed for `PENDING` orders only (with stock restoration).
6. **Manager Onboarding:** Admin creates or promotes managers and assigns stores (no manager self-registration).
7. **Forgot Password:** Real email reset (SMTP/Resend) within 96h scope.
8. **Integrations & Secrets:** Stripe test mode / sandbox credentials first; zero hardcoded secrets.
9. **Online Payment Provider:** Stripe Checkout Sessions created server-side from Express; payment status confirmed only through signature-verified Stripe webhooks. COD remains a separate payment method with no online session.

### Remaining Confirmations / Documented Assumptions
1. **Delivery Fee Scope (Assumption):** Flat delivery fee per `checkoutGroup` (or per store order) — currently documented as a configurable server-side constant per `checkoutGroup` unless per-store shipping is requested.
2. **Cancelling a `PENDING` Order Already `PAID` via Stripe (Assumption):** If a customer cancels a `PENDING` order whose `paymentStatus` is `PAID`, `paymentStatus` transitions to `REFUND_PENDING` (or cancellation is restricted to `UNPAID`/`COD` `PENDING` orders). See [WORKFLOWS.md](../workflows/WORKFLOWS.md) for the documented assumption.
3. **Stripe Charge Currency (Pending):** All documents assume `BDT`. BDT support must be confirmed on the target Stripe account before implementation; if BDT is unavailable, the charge currency and any conversion/rounding rule must be decided and applied consistently to `payments.amount`, item totals and `grandTotal`.
4. **Admin Refund Endpoint & Partial Refunds (Pending):** Refund lifecycle (`REFUND_PENDING → REFUNDED`) and Stripe refund reconciliation are documented in `WORKFLOWS.md`, but no admin refund API endpoint is specified yet, and no rule exists for partially refunding one store order inside a `PAID` multi-store checkout group.

### Resolved by Payment Provider Migration (Previously Open)
- **Stripe failure/retry cart policy (resolved):** For `STRIPE` checkouts the cart is cleared only after a verified `PAID` webhook (COD keeps its own clear-on-creation rule in `WORKFLOWS.md` Section 6). On failed, expired or cancelled Stripe payment the cart is retained, the checkout group is cancelled and stock is restored once; retrying starts a **new** checkout group with a **new** Stripe Checkout Session (see `WORKFLOWS.md` Sections 6–7).
