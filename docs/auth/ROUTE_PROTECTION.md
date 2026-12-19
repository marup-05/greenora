# Greenora — Route Protection & Access Control Specification

**Status:** Baseline for implementation (auth/route gate)  
**Scope:** Frontend route resolution, guest redirect + return URL, role-based page guards, middleware/layout responsibilities, and API authorization matrix  
**Related Docs:** [REQUIREMENTS.md](../requirements/REQUIREMENTS.md) | [GREENORA_ARCHITECTURE.md](../architecture/GREENORA_ARCHITECTURE.md) | [DATABASE.md](../database/DATABASE.md) | [API.md](../api/API.md) | [WORKFLOWS.md](../workflows/WORKFLOWS.md) | [UI_UX_SPECIFICATION.md](../ui-ux/UI_UX_SPECIFICATION.md)

This document defines *who can open which route and what happens when they cannot*. It does not change the auth mechanism, API contracts, or any pending decisions. The Express API remains the final authority: frontend guards exist for UX and must never be the only enforcement.

---

## 1. Principles

1. **Deny by default:** every route is either explicitly public or requires a named role. New protected routes must be added to this matrix and to the guard matcher.
2. **Two layers, one truth:** Next.js guards redirect/render access states; Express re-validates the session, role, ownership and resource scope on every request. Hiding a button is never authorization.
3. **Never trust client state for identity:** role/store checks use the verified session (server-verified token payload or `/auth/me`), never a cookie/header/localStorage value the browser can edit.
4. **Canonical roles:** `GUEST` (unauthenticated), `CUSTOMER`, `MANAGER`, `ADMIN`. Role enum values are uppercase everywhere.
5. **No open redirects:** return URLs are relative same-site paths only.
6. **No redirect loops:** unauthenticated → login; authenticated-but-wrong-role → `/forbidden`; already-authenticated on auth pages → role home (or validated return URL).
7. **Deactivation is immediate:** `isActive === false` blocks access on the next API check even if a token is still valid.

---

## 2. Role Homes & Defaults

| Role | Home after login (no valid `redirect`) | Primary shell |
| :--- | :--- | :--- |
| `ADMIN` | `/admin` | Admin dashboard shell |
| `MANAGER` | `/manager` | Manager dashboard shell (requires assigned active store) |
| `CUSTOMER` | `/` | Public/customer shell |
| `GUEST` | `/login` when accessing a protected route | Public shell |

- **Guest → `/login?redirect=<encoded-original-path-and-query>`** for every protected route.
- **Authenticated user opening `/login`, `/register`, `/forgot-password`:** redirect to validated `redirect` if present and allowed for the role, otherwise to their role home.
- **`/reset-password?token=...`** stays reachable for everyone (token is the authority); authenticated users are not blocked from it.
- **Authenticated user without permission for a route:** render `/forbidden?from=<encoded-path>` (HTTP 403 semantics) with a clear message and a link to their role home. Do **not** silently bounce (avoids loops and confusing toasts).

---

## 3. Route Inventory & Protection Matrix

Legend: **Allow** = render normally · **Login** = redirect to `/login?redirect=...` · **403** = `/forbidden`.

### 3.1 Public & Auth Routes

| Route | Group | GUEST | CUSTOMER | MANAGER | ADMIN | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `/` | Public | Allow | Allow | Allow | Allow | Home; header adapts to session |
| `/shop` | Public | Allow | Allow | Allow | Allow | Public catalogue; product cards link to protected details |
| `/login` | Auth | Allow | Role home / `redirect` | Role home / `redirect` | Role home / `redirect` | Keeps `redirect` param |
| `/register` | Auth | Allow | Role home / `redirect` | Role home / `redirect` | Role home / `redirect` | Always creates `CUSTOMER` |
| `/forgot-password` | Auth | Allow | Allow | Allow | Allow | Generic success message |
| `/reset-password` | Auth | Allow | Allow | Allow | Allow | Requires valid `token` query; invalid/expired → error state |
| `/forbidden` | Shared | Allow (renders login CTA) | Allow | Allow | Allow | 403 page with role-aware home link; shows `from` only after local validation |

### 3.2 Protected Routes

| Route | Group | GUEST | CUSTOMER | MANAGER | ADMIN | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `/product/[productId]` | Authenticated (all roles) | Login | Allow | Allow | Allow | Protected product details; return to exact URL after login. Buy controls CUSTOMER-only |
| `/profile` | Authenticated (all roles) | Login | Allow | Allow | Allow | Read-only account info; update endpoint **[Pending]** |
| `/account` | Customer | Login | Allow | 403 | 403 | Customer dashboard (`GET /dashboards/customer`) |
| `/cart` | Customer | Login | Allow | 403 | 403 | Multi-store cart |
| `/checkout` | Customer | Login | Allow | 403 | 403 | Split checkout, COD / Stripe |
| `/checkout/success` | Customer | Login | Allow (owner) | 403 | 403 | Requires `groupId`; server confirms payment; poll `GET /checkouts/:id` |
| `/checkout/cancelled` | Customer | Login | Allow (owner) | 403 | 403 | UX only; never implies payment success |
| `/my-orders` | Customer | Login | Allow | 403 | 403 | Own orders only (`GET /orders/me`) |
| `/my-orders/[orderId]` | Customer | Login | Allow (owner) | 403 | 403 | Ownership enforced by API; non-owner → 404/403 state |
| `/manager` | Manager | Login | 403 | Allow | 403 | Requires `storeId` + active store; otherwise `/forbidden?reason=no-store` |
| `/manager/products` | Manager | Login | 403 | Allow | 403 | Create/edit/deactivate own store products; image via ImgBB upload |
| `/manager/inventory` | Manager | Login | 403 | Allow | 403 | Stock updates for own store |
| `/manager/orders` | Manager | Login | 403 | Allow | 403 | Store-scoped order list |
| `/manager/orders/[orderId]` | Manager | Login | 403 | Allow | 403 | Non-store order → 403/404 state (API enforces store scope) |
| `/manager/store` | Manager | Login | 403 | Allow | 403 | Store profile; status read-only |
| `/admin` | Admin | Login | 403 | 403 | Allow | Admin dashboard |
| `/admin/users` | Admin | Login | 403 | 403 | Allow | Users, status, create/promote managers |
| `/admin/stores` | Admin | Login | 403 | 403 | Allow | Store create/edit/assign/status |
| `/admin/categories` | Admin | Login | 403 | 403 | Allow | Category CRUD + images |
| `/admin/orders` | Admin | Login | 403 | 403 | Allow | All orders (read-only) |
| `/admin/transactions` | Admin | Login | 403 | 403 | Allow | Payment transactions (refund action **[Pending]**) |

### 3.3 Non-Route Surface

| Surface | GUEST | CUSTOMER | MANAGER | ADMIN |
| :--- | :--- | :--- | :--- | :--- |
| AI Assistant sheet (`/ai/chat`, `/ai/recommendations`) | Hidden; trigger absent | Allow | Allow | Allow |
| Header cart icon/badge | Hidden | Allow | Hidden | Hidden |
| Role dashboard links in header/user menu | Hidden | Customer links only | Manager link only | Admin link only |

---

## 4. Guest Redirect & Return URL Contract

### 4.1 Query parameter
- Parameter name: **`redirect`** (single value).
- Built as: `/login?redirect=${encodeURIComponent(pathname + search)}`.
- Example: guest opens `/product/65f1c2a9e4b0d3a1b2c3d4e5` → `/login?redirect=%2Fproduct%2F65f1c2a9e4b0d3a1b2c3d4e5`.
- The original query string is preserved (e.g., `/shop?categoryId=...` when a guard redirects from a query-bearing path).

### 4.2 Validation (client, before every navigation)
A `redirect` value is accepted only if **all** are true:
1. Query value is decoded **once**, then validated.
2. Starts with a single `/` and does **not** start with `//`.
3. Contains no scheme (`http:`, `https:`, `javascript:`, `data:`, etc.), no backslash `\`, no control characters or whitespace-prefixed protocol tricks.
4. After normalising `..`/`.` segments, the resolved path still starts with `/` and cannot escape the site.
5. Is not an auth page itself (`/login`, `/register`, `/forgot-password`, `/reset-password`) to prevent loops.
6. Length ≤ 512 characters.

If invalid or missing → role home (Section 2). Validate again before use after login/Google return; never pass the raw value to `window.location`.

### 4.3 Return-URL flow examples
- **Product details (critical path):** Guest clicks product card on `/shop` → route guard sends `/login?redirect=%2Fproduct%2F<id>` → successful email/password or Google login → validate `redirect` → navigate to `/product/<id>`.
- **Cart/Checkout/Orders:** Guest opens `/cart` → login → return to `/cart`.
- **Role mismatch:** Customer logs in with `redirect=/admin/users` → path is valid but role is not allowed → navigate `/forbidden?from=%2Fadmin%2Fusers` (never render the admin page; API would return 403 anyway).
- **Google OAuth:** the validated `redirect` value must survive the Google round-trip (stored in `state`/session storage per chosen OAuth flow). Exact Google flow (ID-token POST vs code flow) is **[Pending]** in existing docs; both must return the same validated path.
- **Registration:** new users are always `CUSTOMER`; after auto-login apply the same redirect validation.

---

## 5. Enforcement Layers (Next.js + Express)

### 5.1 Next.js layers
1. **Middleware (edge) — first gate for app routes:** reads auth cookies (`accessToken`, `refreshToken`), establishes whether the session is authenticated and the role, then:
   - protected route + unauthenticated → redirect to `/login?redirect=<encoded path+query>`;
   - protected route + wrong role → redirect `/forbidden?from=<encoded path>`;
   - `/manager/*` + `MANAGER` without `storeId` → `/forbidden?reason=no-store`;
   - auth pages + authenticated → role home or validated `redirect`;
   - public routes → continue.
   - Must ignore static assets, `_next/*`, `favicon`, and `/api/v1/*` rewrite traffic (API proxy must not be redirected to HTML).
   - **[Pending — verification mechanism]:** existing docs require the guard to verify the session, but do not decide whether middleware verifies the JWT locally (shared `JWT_SECRET` in the Next.js deployment) or calls Express `GET /auth/me` forwarding cookies. Implement one approach; do not add secrets to the browser.
2. **Protected layouts (server):** `(customer)`, `(manager)`, `(admin)` shells and `product/[productId]` layout re-check the session server-side (using the same verified-session source) and render the role navigation only for the matching role. Client-side `useSession`-style redirects are fallback only.
3. **UI conditional rendering:** hide/disable actions the role cannot perform (e.g., cart for non-customers, manager store-status field). This is UX, not security.
4. **API client behaviour:** on `401`, attempt **one** `POST /auth/refresh` (cookie-based, same-origin `/api/v1` proxy) and replay the original request once; if refresh fails or a second `401` occurs → clear client auth state, navigate to `/login?redirect=<current path>`, show info toast. On `403` for a page-level fetch → `/forbidden`; for mutations → `toast.error`. On account-disabled response → `/login?error=account_disabled`.

### 5.2 Express layers (authoritative)
- `requireAuth`: verifies `accessToken`, loads/checks `user.isActive === true`, attaches `req.user` (`sub`, `role`, `storeId`). Inactive/missing → `401/403` with standard error envelope.
- `requireRole(...roles)`: rejects other roles with `403 FORBIDDEN`.
- `requireManagerStore`: `role === 'MANAGER'` and `req.user.storeId` is present and the store is `ACTIVE`; store scope is always taken from `req.user.storeId`, never from request body/query.
- Ownership checks in services: customer resources matched to `req.user.sub`; manager resources matched to `req.user.storeId`; admin read/all per API matrix.
- `POST /payments/stripe/webhook` is **not** session-authenticated: it is authenticated by raw-body Stripe signature verification.

---

## 6. API Authorization Matrix

Base path `/api/v1`. "Auth" = any authenticated active role. Ownership requirements apply in addition to the role.

| Endpoint(s) | GUEST | CUSTOMER | MANAGER | ADMIN | Ownership / scope rule |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST /auth/register`, `/auth/login`, `/auth/google`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/refresh` | Allow | Allow | Allow | Allow | Credential/reset-token/cookie based |
| `POST /auth/logout`, `GET /auth/me` | 401 | Allow | Allow | Allow | Self only |
| `GET /products` | Allow | Allow | Allow | Allow | Active products in active stores only |
| `GET /products/:id` | 401 | Allow | Allow | Allow | Requires auth; inactive handling per API |
| `POST /products` | 401 | 403 | Allow | 403 | `storeId` forced from manager's store |
| `PATCH /products/:id`, `DELETE /products/:id` | 401 | 403 | Allow (owner) | Allow | Manager only for products in own store |
| `POST /uploads/image` | 401 | Allow (avatar) | Allow | Allow | File validation server-side; returns `imageUrl` |
| `GET /stores`, `GET /stores/:id` | Allow | Allow | Allow | Allow | Public active stores |
| `GET /manager/store`, `PATCH /manager/store` | 401 | 403 | Allow | 403 | Manager's own store; cannot change `status`/`managerId` |
| `GET /categories` | Allow | Allow | Allow | Allow | Public active categories |
| `POST/PATCH/DELETE /admin/categories` | 401 | 403 | 403 | Allow | Admin only |
| `GET/POST/PATCH/DELETE /cart*` | 401 | Allow | 403 | 403 | Customer's own cart |
| `POST /checkouts`, `GET /checkouts/:id` | 401 | Allow (owner) | 403 | 403 | `customerId` from session |
| `GET /orders/me` | 401 | Allow | 403 | 403 | Own orders |
| `GET /orders/:id` | 401 | Allow (owner) | Allow (store) | Allow | Customer owner; manager own store; admin all |
| `PATCH /orders/:id/cancel` | 401 | Allow (owner) | 403 | 403 | Owner + `orderStatus === 'PENDING'` only |
| `GET /manager/orders`, `PATCH /manager/orders/:id/status` | 401 | 403 | Allow | 403 | Store-scoped; state machine validated |
| `GET /admin/orders` | 401 | 403 | 403 | Allow | Admin only |
| `POST /payments/stripe/checkout-session` | 401 | Allow (owner) | 403 | 403 | Customer owns the `STRIPE` checkout group |
| `POST /payments/stripe/webhook` | Stripe signature only | — | — | — | No session auth; raw body + `Stripe-Signature` |
| `GET /admin/transactions` | 401 | 403 | 403 | Allow | Admin only |
| `GET/PATCH /admin/users*`, `POST /admin/managers`, `GET/POST/PATCH /admin/stores*` | 401 | 403 | 403 | Allow | Admin only; promote/create manager requires valid store |
| `GET /dashboards/admin` | 401 | 403 | 403 | Allow | Admin |
| `GET /dashboards/manager` | 401 | 403 | Allow | 403 | Scoped to manager's `storeId` |
| `GET /dashboards/customer` | 401 | Allow | 403 | 403 | Customer |
| `POST /ai/chat`, `POST /ai/recommendations` | 401 | Allow | Allow | Allow | Auth required; Gemini key server-side |

---

## 7. Special Flows & Edge Cases

- **Protected product details:** middleware sends guests to `/login?redirect=<product URL>`; Express `GET /products/:id` independently returns `401` for guests. If a stale client session triggers `401` after page load, the API client performs the refresh-then-login flow preserving the product URL.
- **Checkout success/cancelled pages:** protected for `CUSTOMER`; the page never treats URL parameters as proof of payment — only `GET /checkouts/:id` server state (driven by verified Stripe webhooks) may show `PAID`.
- **Session expired mid-form:** the API client's single refresh attempt preserves the request; if it fails, redirect to login with `redirect` to the current page so the user can resume (unsaved form data may be lost; show info toast).
- **Deactivated account:** API returns `401/403`; client clears session state and redirects to `/login?error=account_disabled` with a clear error message. Google sign-in for an inactive account is rejected by `POST /auth/google` with `403` (WORKFLOWS §3).
- **Logout:** `POST /auth/logout` clears cookies and `refreshTokenHash`; navigate to `/login` with `toast.success("Signed out")`; protected pages must not remain in history as usable (API rejects the revoked session anyway).
- **Role changes while signed in:** if an Admin promotes a customer to Manager, the user's next `/auth/me`/refresh resolves the new role; middleware/layout must re-check on navigation rather than caching the role indefinitely. Admin/deactivated changes must never be bypassable via an old cached role for API calls.
- **Manager without active store:** `requireManagerStore` rejects APIs; UI redirects `/manager/*` to `/forbidden?reason=no-store` with "No active store is assigned to your account. Contact an administrator."
- **Ownership failures:** non-owner accessing `/my-orders/[id]` or `/checkouts/:id` receives `403/404` from API → render not-found/forbidden state; never leak whether the resource exists.
- **Admin cannot use customer cart/checkout:** admin routes to those pages render 403; admin can still view orders via `/admin/orders`.

---

## 8. Pending Decisions & Assumptions

- **JWT verification in Next.js middleware (Pending):** shared-secret local verification vs. calling Express `/auth/me` with forwarded cookies is not decided in existing docs; either must not expose secrets client-side.
- **Google OAuth flow (Pending):** `POST /auth/google {idToken}` vs. `GET /auth/google` code flow is still open; both must support the validated `redirect` return path.
- **Chosen in this spec (UI-level, no business change):** role home mapping (`/` for customer, `/manager`, `/admin`), `/forbidden` page, `/account` customer dashboard route, `/my-orders` naming aligned with the architecture comment, and refresh-once client behaviour.
- **Missing API endpoints affecting pages:** `PATCH /users/me` (profile edit), manager product listing including inactive products, manager listing/demotion, admin refund endpoint/partial refunds — screens/actions remain read-only or hidden until specified.
- **Payment pending items** (see REQUIREMENTS §7): delivery fee scope, cancellation of paid `PENDING` Stripe orders (`REFUND_PENDING` vs blocked), Stripe charge currency/BDT support, refund endpoint/partial refunds. Route guards do not depend on these, but checkout/cancel/refund UI states do.
