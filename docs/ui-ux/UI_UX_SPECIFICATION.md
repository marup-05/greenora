# Greenora — UI/UX Specification

**Status:** Baseline for implementation (UI/UX gate)  
**Stack:** Next.js App Router + TypeScript, Tailwind CSS, shadcn/ui, Motion (`motion/react`), Sonner  
**Scope:** Design system, responsive layouts, page UX, loading/empty/error states, toast feedback, Motion animations  
**Related Docs:** [REQUIREMENTS.md](../requirements/REQUIREMENTS.md) | [GREENORA_ARCHITECTURE.md](../architecture/GREENORA_ARCHITECTURE.md) | [DATABASE.md](../database/DATABASE.md) | [API.md](../api/API.md) | [WORKFLOWS.md](../workflows/WORKFLOWS.md) | [ROUTE_PROTECTION.md](../auth/ROUTE_PROTECTION.md)

This spec describes the client UI only. It does not change backend contracts, roles, features, or any pending business decisions. Where an API or decision is still pending, the UI requirement is marked **[Pending]**.

---

## 1. Design Principles & Scope

1. **Fast to build, hard to misuse:** standard shadcn/ui primitives, one green brand palette, no dark mode, no custom illustration system within the 96-hour window.
2. **Server is the source of truth:** prices, discounts, delivery fee, stock, order totals, payment status and role checks always come from the API. The UI never computes final money values or marks payments paid.
3. **Every async surface has four states:** loading (skeleton), success, empty, error. Every mutation has pending/disabled + success/error feedback.
4. **Mobile-first, dashboard-ready:** public/customer pages are consumer-friendly; Manager and Admin pages use one shared dashboard shell.
5. **Accessible by default:** semantic HTML, visible focus rings, labelled inputs, keyboard-operable dialogs/sheets, contrast-checked palette, reduced-motion support.

**Out of scope (defer unless time remains):** dark theme, multi-language, PWA/offline, product reviews/ratings, wishlists, notification centre, advanced charts library.

---

## 2. Design System

### 2.1 Color Tokens

Define as CSS variables in `globals.css` and map into Tailwind/shadcn theme tokens. Only these semantic tokens are used in components.

| Token | Value | Usage |
| :--- | :--- | :--- |
| `--background` | `#FFFFFF` | Page background |
| `--surface` | `#F8FAFC` | Section bands, sidebar, table header, skeleton base |
| `--card` | `#FFFFFF` | Cards (always with `--border`) |
| `--foreground` | `#0F172A` | Primary text |
| `--muted-foreground` | `#64748B` | Secondary text, helper text, timestamps |
| `--primary` | `#15803D` | Primary buttons, active nav, links, focus ring |
| `--primary-hover` | `#166534` | Primary hover/active |
| `--primary-foreground` | `#FFFFFF` | Text on primary |
| `--primary-soft` | `#F0FDF4` | Tints, selected states, hero background, icon chips |
| `--accent` | `#A3E635` | Small decorative highlights only (never body text on white) |
| `--border` | `#E2E8F0` | Card/table/section borders |
| `--input` | `#CBD5E1` | Input/select/textarea borders |
| `--ring` | `#15803D` | Focus-visible ring |
| `--success` | `#16A34A` | Paid, delivered, in-stock |
| `--success-soft` | `#F0FDF4` | Success badge/banner background |
| `--warning` | `#D97706` | Low stock, pending states |
| `--warning-soft` | `#FFFBEB` | Warning badge background |
| `--destructive` | `#DC2626` | Errors, delete, cancelled/failed |
| `--destructive-soft` | `#FEF2F2` | Error badge/banner background |
| `--info` | `#2563EB` | Processing/confirmed/informational |
| `--info-soft` | `#EFF6FF` | Info badge background |

### 2.2 Status Badge Colors

All statuses use the shared `StatusBadge` component (dot + label, soft background, uppercase-safe label).

| Domain | Value → Color |
| :--- | :--- |
| Order `orderStatus` | `PENDING` amber · `CONFIRMED` blue · `PROCESSING` indigo · `READY_FOR_DELIVERY` sky · `OUT_FOR_DELIVERY` violet · `DELIVERED` green · `CANCELLED` red |
| Payment / order `paymentStatus` | `UNPAID` slate · `PENDING` amber · `PAID` green · `FAILED` red · `CANCELLED` slate-red · `EXPIRED` slate · `REFUND_PENDING` orange · `REFUNDED` teal |
| Checkout group `status` | `PENDING` amber · `PARTIAL` orange · `CONFIRMED` blue · `COMPLETED` green · `CANCELLED` / `FAILED` red |
| Store `status` | `PENDING` amber · `ACTIVE` green · `INACTIVE` slate |
| Product stock | In stock green-soft · Low stock (`0 < stock <= lowStockThreshold`) amber · Out of stock red |

### 2.3 Typography

- **Family:** `Inter` via `next/font/google` (weights 400/500/600/700, `display: swap`), fallback system sans. One family for headings and body.
- **Numerals:** `tabular-nums` on all prices, totals, counts and order numbers.

| Style | Mobile | Desktop | Weight | Notes |
| :--- | :--- | :--- | :--- | :--- |
| H1 / Hero | 30/36 | 40/48 | 700 | `tracking-tight` |
| H2 / Page title | 24/32 | 30/38 | 700 | `tracking-tight` |
| H3 Section | 20/28 | 20/28 | 600 | |
| H4 / Card title | 16/24 | 16/24 | 600 | |
| Body | 16/24 | 16/24 | 400 | 14/20 allowed inside dense dashboard tables |
| Label | 14/20 | 14/20 | 500 | Form labels, buttons, nav |
| Caption / Helper | 12/16 | 12/16 | 400 | `muted-foreground` |
| Price | 20/28 | 24/32 | 600 | `tabular-nums`; old price 14/20 line-through muted |

### 2.4 Spacing, Radius, Elevation, Breakpoints

- **Spacing unit:** 4px. Use Tailwind scale `1,2,3,4,5,6,8,10,12,16`. Section vertical rhythm: `py-10` mobile, `py-16` desktop. Card padding: `p-4` mobile, `p-6` desktop. Form field gap: `gap-2`; form block gap: `gap-5`.
- **Container:** `mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8`.
- **Radius:** cards `rounded-xl`, inputs/buttons `rounded-lg`, badges/pills/avatars `rounded-full`.
- **Elevation:** borders first; `shadow-sm` on cards/menus, `shadow-md` only on floating sheets/popovers/dropdowns.
- **Breakpoints (Tailwind defaults):**

| Tier | Width | Layout rule |
| :--- | :--- | :--- |
| Mobile | `< 640px` | 1 column; header menu + filters in `Sheet`; sticky checkout/cart action bars |
| Tablet | `640px – 1023px` (`sm`/`md`) | 2-column grids; dashboard sidebar collapses into top-bar `Sheet` |
| Desktop | `>= 1024px` (`lg`/`xl`) | 3–4 column product grids; persistent sidebar (256px) on dashboards; sticky filter sidebar on Shop |

### 2.5 Reusable Components

Use shadcn/ui installed components and thin app wrappers; do not build parallel primitives.

| Pattern | Implementation |
| :--- | :--- |
| Buttons | shadcn `Button`: `default` (primary), `outline`, `ghost`, `secondary`, `destructive`; sizes `sm`, `default`, `lg`, `icon`. Loading state = spinner + `disabled`, label preserved |
| Forms | shadcn `Form` (`react-hook-form` + `zodResolver`), `Input`, `Textarea`, `Select`, `Checkbox`, `RadioGroup`, `Label`; inline error text under field |
| Cards | `Card` + `CardHeader/Title/Content/Footer` for products, KPIs, order groups, auth forms |
| Data tables | shadcn `Table` inside bordered card; toolbar above (search/filters), pagination footer below; horizontal scroll on mobile with first column sticky where feasible |
| Dialogs | `Dialog` for create/edit forms; `AlertDialog` for destructive confirmations (cancel order, deactivate user, delete/deactivate product/category) |
| Mobile panels | `Sheet` for mobile nav, Shop filters, AI assistant, order detail on mobile |
| Feedback | `Badge`, `Alert`/banner, `Skeleton`, `Separator`, `Progress`, `Toaster` (Sonner) |
| Navigation | `Breadcrumb`, `Tabs` (order status filters), `Pagination` (prev/next + page numbers), `DropdownMenu` (user menu, row actions), `Avatar` |
| Uploads | `ImageUploadField`: real `<input type="file" accept="image/jpeg,image/png,image/webp">` (never a URL text field), client check ≤ 5 MB, preview, progress, uploads to `POST /api/v1/uploads/image`, stores returned `imageUrl` |
| App components | `PageHeader` (title, description, actions), `ProductCard`, `PriceBlock`, `StockBadge`, `StatusBadge`, `EmptyState` (icon, title, description, CTA), `ErrorState` (message, retry), `StatCard`, `OrderStatusTimeline`, `StoreGroupCard`, `ConfirmDialog`, `PaginationBar`, `Currency` (`BDT` formatting, `tabular-nums`) |
| AI assistant | Global `AssistantSheet` (floating trigger button) for authenticated users |

### 2.6 Forms & Validation Pattern

1. Client validation: Zod schema mirroring the documented API DTO (required fields, email, password 8–72, quantity `1..99`, price `> 0`, discount `0..90`, `reason` ≤ 300, AI message ≤ 500, text lengths).
2. Server validation: always map the error envelope `{ success: false, message, errorCode, errors: [{ field, message }] }` back to fields and show a form-level banner when no field matches.
3. On submit: disable button + spinner; prevent double submit; focus first invalid field.
4. Success: `toast.success(...)`, close dialog, refresh server data (invalidate/re-fetch), never rely on optimistic money/stock values.
5. Never show raw stack traces or unhandled fetch errors; show human copy + `ErrorState`/toast.

---

## 3. Responsive & Navigation Rules

- **Public/Customer header:** logo (Home), links `Home`, `Shop`; right side: cart icon with item-count badge (CUSTOMER), AI assistant trigger for authenticated users, user menu (role dashboard link, `/profile`, logout) or `Login`/`Register` buttons for guests. Below `md`, links collapse into a hamburger `Sheet`.
- **Footer:** brand blurb, quick links (`Home`, `Shop`, `My Orders`/`Login` conditional), role dashboard link if signed in, copyright line. 4-column on `lg`, stacked/simple grid on mobile.
- **Dashboard shell (Manager/Admin):** desktop fixed left sidebar (256px) with section nav + active state + logo; top bar with mobile menu button, page title/breadcrumb, user menu. Content area: `p-4 sm:p-6 lg:p-8`, `space-y-6`. Sidebar hidden below `lg` and opened via `Sheet`.
- **Customer account shell:** header + secondary tab/nav (`Account`, `My Orders`, `Cart`); one column on mobile, two-column (summary + recent orders) on `lg`.
- **Touch targets:** minimum 40px height; sticky bottom action bars on mobile for Cart and Checkout.

---

## 4. Page Specifications

### 4.1 Public Home Page (`/`)

Sections in order:
1. **Hero — exactly 3 slides:** full-width band inside container with `rounded-2xl`, brand-soft background, split layout (text left, image right) on desktop, stacked on mobile.
   - Each slide: eyebrow, headline (H1), 1–2 line subtitle, primary CTA (`Shop now` → `/shop`) and optional secondary CTA (e.g., category deep link).
   - Controls: previous/next arrows on desktop (`>= md`), 3 dot indicators (buttons with `aria-label`), pause/play button. Autoplay 6s; pauses on hover, focus-within, when tab hidden, and when `prefers-reduced-motion` is set.
   - Slide content/images are **static client config** in the Home feature (no home-content API is specified); image assets should be reasonably compressed.
2. **Category strip:** from `GET /categories` — grid 2 cols mobile / 3 `sm` / 4 `lg` / 6 `xl` of category cards (image, name) linking to `/shop?categoryId=<id>`. Skeleton chips while loading; hide section on error with a small retry.
3. **Featured products:** from `GET /products?limit=8&sort=discount_desc` (public endpoint) — `ProductCard` grid (1/2/3/4 columns), header with "Featured" + "View all" link to `/shop`. Card shows image, name, store name if included, unit, price/discount, stock badge. Clicking any card navigates to `/product/[productId]` (guests are redirected to login by the route guard — see [ROUTE_PROTECTION.md](../auth/ROUTE_PROTECTION.md)).
4. **Value strip (optional, static):** 3 small items ("Shop local stores", "One cart, multiple stores", "Secure checkout with Stripe or COD"). No unverified delivery-price claims while delivery fee scope is pending.
5. **Footer.**

### 4.2 Public Shop Page (`/shop`)

- **Data:** public `GET /products` with query params: `page`, `limit` (default 12), `search`, `categoryId`, `storeId`, `minPrice`, `maxPrice`, `inStock`, `sort` (`newest`, `price_asc`, `price_desc`, `discount_desc`).
- **URL is state:** filters/sort/page are stored in the query string so links and refresh preserve results.
- **Desktop (`lg+`):** left sticky filter sidebar (280px); right results. **Mobile/tablet:** "Filters" button opens a `Sheet` containing the same form; "Apply" updates URL, "Reset" clears filters.
- **Filter controls:** search input (debounced 300ms), category select (`GET /categories`), store select (`GET /stores`), min/max price inputs (numeric), in-stock checkbox, sort select, active-filter chips with remove, "Clear all".
- **Results header:** result count (`meta.totalItems`), sort select (mobile/tablet), active chips.
- **Product grid:** `ProductCard` grid 1/2/3/4 columns. Card: image (`aspect-[4/3]`, object-cover), name (2-line clamp), unit, effective price + strikethrough `price` when `discountPercent > 0` + discount badge, stock badge, store/category meta if present.
- **Pagination:** `PaginationBar` using `meta.currentPage/totalPages/hasNextPage/hasPrevPage`; prev/next buttons + numbered pages (window of 5) on desktop; prev/next + "Page X of Y" on mobile.
- **States:** skeleton grid of 8 cards; empty state with "Clear filters" + "Browse all products"; error state with retry; loading overlay/dim on filter change (keep previous items dimmed, no full-page spinner).

### 4.3 Protected Product Details (`/product/[productId]`)

- **Access:** any authenticated role (guest redirect handled before render; see ROUTE_PROTECTION). Data from `GET /products/:id` (requires auth; `401` → login redirect with `redirect` to current URL; `404` → not-found state; inactive/unavailable product → "No longer available" state).
- **Layout:** breadcrumb (`Shop / Category / Product`); 2-column on `lg` (image left, details right), stacked on mobile.
- **Content:** image (4:3, rounded), name, store + category badges/links, description, tags, unit, `PriceBlock` (effective price, old price, discount %), stock status (`In stock`, `Low stock — only N left`, `Out of stock`).
- **Purchase panel (CUSTOMER only):** quantity stepper (1 to `min(stock, 99)`), "Add to cart" button → `POST /cart/items`; disabled when out of stock or while pending; success → `toast.success("Added to cart")`, header cart badge updates; stock/limit errors shown inline and as `toast.error`.
- **Other roles (MANAGER/ADMIN):** read-only view; no add-to-cart controls; small note "Purchasing is available to customer accounts."
- **Not included:** reviews, related products unless backed by an existing endpoint (not required).

### 4.4 Cart (`/cart`, CUSTOMER only)

- **Data:** `GET /cart` → `{ cart, groupedByStore, estimatedTotal }` (live price/stock check). Mutations: `PATCH /cart/items/:productId`, `DELETE /cart/items/:productId`, `DELETE /cart`.
- **Layout:** 2-column on `lg` (items left, summary right); single column mobile with sticky bottom summary bar.
- **Store groups:** one `StoreGroupCard` per store: store name, item rows (image, name link to product, unit, unit price, qty stepper, remove icon button, line total), store subtotal. Quantity changes call `PATCH`; remove uses immediate action (no confirm) with disabled row while pending; server response is the source of truth.
- **Validation feedback:** unavailable/out-of-stock items highlighted with reason + "Remove" action; stock-limit errors inline on the row and as `toast.error`; never allow checkout while invalid items remain (server remains authoritative).
- **Summary card:** estimated total from server, note "Final prices, stock and delivery fee are recalculated at checkout" (delivery fee scope **[Pending]**), primary CTA "Proceed to checkout" → `/checkout`, secondary "Clear cart" with `AlertDialog` confirm → `DELETE /cart`.
- **States:** skeleton rows; empty state (cart icon, "Your cart is empty", CTA "Browse shop"); error state with retry; empty state must not show the summary CTA.

### 4.5 Checkout (`/checkout`, CUSTOMER only)

- **Guards:** if cart is empty (or all items invalid) show empty/blocking state with link back to `/cart`/`/shop`.
- **Layout:** 2-column `lg` (form left, sticky summary right); stacked mobile with summary collapse and sticky submit bar.
- **Delivery form:** `name`, `phone`, `address`, optional `note` — Zod validation with inline errors; server `errors[]` mapped to fields.
- **Payment method cards (`RadioGroup`):**
  - **Cash on Delivery (COD):** "Pay in cash when your order arrives." Default allowed; creates per-store orders immediately.
  - **Pay online with Stripe:** "You'll be redirected to Stripe's secure checkout page. Payment is confirmed only after Stripe notifies Greenora." (test mode first). No card fields are rendered in Greenora.
- **Order summary:** groups by store (store name, items snapshot name/qty/line total, per-store subtotal), then delivery fee and grand total **as returned by the server**; show "Totals are calculated securely on the server."
- **Submit:**
  - Single primary button labelled `Place order (COD)` or `Continue to payment`; disabled while pending, prevents double submit.
  - Calls `POST /checkouts` with `{ paymentMethod: 'COD' | 'STRIPE', deliveryInfo }`.
  - **COD:** on success `toast.success("Order placed")` and navigate to `/checkout/success?groupId=<id>` (or order detail); cart badge refreshes.
  - **Stripe:** if response includes `checkoutUrl`, redirect the browser via `window.location.assign(checkoutUrl)`; if missing, call `POST /payments/stripe/checkout-session` with `{ checkoutGroupId }` and then redirect. Init failure → `toast.error`, stay on page; group stays `PENDING` and the button can retry.
- **Not trusted:** the client never marks payment paid and never displays "Paid" from the success redirect alone.

**Checkout Success (`/checkout/success?groupId=...`)** — protected, customer owner:
- Read `checkoutGroupId` from query (and `session_id` is ignored for state). Fetch `GET /checkouts/:id`.
- **`PENDING`:** neutral "Confirming your payment…" panel with spinner + text "This page updates automatically once Stripe confirms your payment." Poll every ~2.5s (stop after ~60s, show manual "Refresh status" button + link to `/my-orders`). No success toast yet.
- **`PAID` / group `CONFIRMED`:** success state with check icon, order numbers per store (links to `/my-orders/[orderId]`), paid total, CTA "View orders"/"Continue shopping"; one `toast.success("Payment confirmed")` when transitioning to paid in-session; refresh cart badge.
- **`FAILED` / `EXPIRED`:** failure state explaining payment was not completed, stock was restored and cart was saved; CTAs "Try again" → `/checkout`, "View orders". (Retry starts a new checkout group per WORKFLOWS.)

**Checkout Cancelled (`/checkout/cancelled?groupId=...`)** — protected, customer owner:
- Message "Payment cancelled — your cart is saved." Fetch `GET /checkouts/:id` when possible: if group still `PENDING` and payable, offer "Resume payment" which calls `POST /payments/stripe/checkout-session` (reuses open session) then redirects; otherwise offer "Back to checkout" → `/checkout`. Never show paid state here.

### 4.6 Auth Pages (public layout, centered card)

- **`/login`:** email, password (show/hide toggle), submit; "Continue with Google" button; links "Forgot password?" and "Create account"; preserves `redirect` query param through links and Google flow. Inline field errors; server error banner; disabled/loading submit. Success → `toast.success("Welcome back")` and validated redirect/role home.
- **`/register`:** name, email, password (8–72), confirm password; client match validation; creates CUSTOMER only (no role picker); on success auto-session → redirect (validated `redirect` or role home) with welcome toast.
- **`/forgot-password`:** email input; always shows generic success panel "If an account exists for this email, a reset link has been sent." Errors only for network/validation.
- **`/reset-password?token=...`:** new password + confirm; invalid/expired token state with link to request a new one; success panel + "Sign in" link, `toast.success`.
- Deactivated account (`isActive: false`): login error banner/toast "Your account has been deactivated. Contact support." and session cleared.

### 4.7 Customer Account Pages

- **`/account` (customer dashboard):** greeting, 3–4 `StatCard`s (orders by status from `GET /dashboards/customer`), recent orders list (order number, store, total, status badge, link to detail), quick links to Shop, Cart, AI assistant. Skeleton cards/list; empty state when no orders.
- **`/my-orders`:** paginated list from `GET /orders/me` (`page`, `limit`, optional status tab). Each row/card: order number, store name, date, item count, total, order status + payment status badges, link to detail. Status `Tabs`: All + statuses. Skeleton rows; empty state "No orders yet" with CTA to `/shop`; error state with retry.
- **`/my-orders/[orderId]`:** `GET /orders/:id` (owner). Header with order number + status badges; `OrderStatusTimeline`; store info; items table/cards from snapshots (image, name, unit, qty, unit price, line total); subtotal/discount/total; delivery info; payment reference/status. If `orderStatus === 'PENDING'`: "Cancel order" destructive outline button → `AlertDialog` with optional reason (`max 300`) → `PATCH /orders/:id/cancel`; success `toast.success("Order cancelled")` and refresh. If payment was `PAID` via Stripe, cancellation leads to `REFUND_PENDING` per WORKFLOWS (pending business confirmation; show resulting badge, no refund action here). For non-pending orders the cancel action is hidden with helper text.
- **`/profile` (all authenticated roles):** read-only account card (name, email, role, image/avatar, assigned store for managers). Avatar upload uses `ImageUploadField` if a profile-update endpoint becomes available **[Pending — no profile update endpoint is specified in API.md]**.

### 4.8 Store Manager Pages (dashboard shell, `/manager/*`)

All data is scoped by the backend to the manager's assigned `storeId`; the UI never sends or overrides `storeId`.

- **`/manager` (dashboard):** `GET /dashboards/manager?days=30`. KPI `StatCard` grid: total products, in stock, low stock, out of stock, store revenue, orders grouped by status (badge list/cards). `days` segmented control `7 / 30 / 90`. `topProducts` table and `recentOrders` list (links to `/manager/orders?status=...`). Skeleton KPI/list; error with retry; empty states ("No orders yet", "No products yet" → CTA create product).
- **`/manager/products`:** product list for the assigned store with search/status filter; columns: image, name, category, price/discount, stock badge, active toggle, actions (Edit, Deactivate/Delete). "Add product" opens a `Dialog` (or `/manager/products/new`) with: name, description, category select, tags input, unit, price, discount %, stock, low stock threshold, `ImageUploadField` (required image file upload → ImgBB URL), active checkbox. Edit reuses the form; changing image requires uploading a new file. Deactivate/delete uses `AlertDialog`; API soft-deactivates when referenced by orders. Validation inline; success/failure toasts; skeleton table. **[Pending: a manager-scoped product listing endpoint including inactive products is not specified in API.md; public `GET /products` returns active products only.]**
- **`/manager/inventory`:** stock-focused view of own products: table with stock, lowStockThreshold, stock badge, inline stock update control ("Update stock" dialog or row edit → `PATCH /products/:id`), filter chips `All / Low stock / Out of stock`. Highlight rows with warning/destructive soft colors. No bulk import. Toasts on success/error.
- **`/manager/orders`:** `GET /manager/orders` paginated, filter tabs by `orderStatus`, search by order number if server supports it (not in DTO; omit if absent). Row: order number, customer name (from deliveryInfo), items count, total, payment status, order status, date. Open `/manager/orders/[orderId]` or detail sheet: items snapshot, delivery info, totals, payment status; status progression action shows the only next valid transition (`CONFIRMED → PROCESSING → READY_FOR_DELIVERY → OUT_FOR_DELIVERY → DELIVERED`) with confirm dialog → `PATCH /manager/orders/:id/status`; success toast + refresh. **[Pending: manager-initiated CANCELLED has no documented stock/refund rule; do not expose a manager cancel button until decided.]**
- **`/manager/store`:** `GET/PATCH /manager/store`. Form: name, description, address, phone, store image (`ImageUploadField`); save button with pending state + toast. Store `status` shown as read-only badge with helper text "Store status is managed by an administrator." Manager cannot change status or `managerId`.

### 4.9 Admin Pages (dashboard shell, `/admin/*`)

- **`/admin` (dashboard):** `GET /dashboards/admin?days=30`. KPI cards: total users (+ breakdown by role/active), active stores, total products, orders by status, verified revenue (webhook-verified `PAID` only). `days` control `7 / 30 / 90`. `revenueSeries`: dependency-free bar/sparkline rendered with Tailwind/SVG (no chart package required; adding a chart library needs approval). `recentTransactions` table (links to `/admin/transactions`) and `topProducts` list. Skeleton blocks; error retry; empty states per widget.
- **`/admin/stores`:** `GET /admin/stores` paginated with status filter + search. Table: name, address, status badge, manager name, created date, actions. "Add store" `Dialog` (name, description, address, phone, image upload, status). Row actions: Edit, Assign/Change manager (select existing manager or link to create manager), set status `PENDING / ACTIVE / INACTIVE` (confirm). Approve action = set `ACTIVE`. Skeleton; empty state "No stores yet".
- **`/admin/users`:** `GET /admin/users` paginated, filters role/isActive/search. Table: name, email, role badge, active badge, assigned store (managers), actions. Toggle active via `AlertDialog` → `PATCH /admin/users/:id/status` (deactivating self should be prevented by backend; UI disables for own account). "Create / promote manager" dialog: tabs "Promote existing user" (searchable user select by `userId`) and "Create new manager" (name, email, password + store select) → `POST /admin/managers`; store required; success toast + refresh. **[Pending: manager listing endpoint and role/demotion edits beyond `POST /admin/managers` are not specified; provide only the documented actions.]**
- **`/admin/categories`:** list/grid from `GET /categories?activeOnly=false` (name, slug, image, active badge, description). Create/edit `Dialog`: name, description, image upload (required), active toggle → `POST/PATCH /admin/categories`; delete/deactivate with `AlertDialog` → `DELETE /admin/categories/:id` (server sets inactive if products exist). Toasts + refresh.
- **`/admin/orders`:** `GET /admin/orders` paginated, filters `orderStatus`, `storeId`. Table: order number, store, customer, total, order status, payment status, date; detail view via `/orders/:id` (admin) in a `Sheet`/page. Read-only (no admin status mutation endpoint documented).
- **`/admin/transactions`:** `GET /admin/transactions` paginated, filters `method` (`COD`/`STRIPE`), `status`. Table: transaction ID, checkout group reference, customer, method, type (`PAYMENT`/`REFUND`), amount, status badge, Stripe object ID (truncated with tooltip), created date. Highlight `REFUND_PENDING` rows. **[Pending: no admin refund endpoint/partial-refund rule is specified; show status only, no refund action until decided.]**

### 4.10 Gemini AI Assistant (authenticated users, all roles)

- **Entry:** floating round button (Sparkles icon) bottom-right on public/customer/account pages and in dashboard shells; opens `AssistantSheet` (right side, ~420px on desktop; full-height bottom sheet on mobile). Hidden for guests (guests see Login instead on gated pages).
- **Content:** header ("Greenora Assistant" + disclaimer "Answers use the live product catalogue" + clear-chat icon), scrollable message list (user right/primary-soft bubble, assistant left/surface bubble), product cards attached to assistant replies from `recommendedProducts` (image, name, price, unit, stock badge; link → `/product/[id]`), typing indicator while pending, input textarea (max 500 chars with counter) + send button (disabled when empty/pending).
- **API:** `POST /ai/chat` with `{ message, history }`; history is component state only (no persistence). Optional quick-prompt chips.
- **Errors:** timeout/500 → inline assistant message "I couldn't reach the assistant. Please try again." with Retry, plus `toast.error` only for the first failure; 429 → "Too many requests, please wait a moment." Enter sends, Shift+Enter newline; focus trap handled by `Sheet`.

---

## 5. Loading Skeletons

Use shadcn `Skeleton` with `animate-pulse`; match final layout dimensions to avoid layout shift.

| Surface | Skeleton |
| :--- | :--- |
| Home categories/featured | Category card placeholders; 4–8 product card skeletons |
| Shop grid | 8 product card skeletons (image block, 2 text lines, price line) + filter sidebar placeholder on desktop |
| Product detail | Image block + title/price/description/button placeholders |
| Cart | 3 item-row blocks + summary block |
| Orders / transactions / admin tables | Header row + 5–8 row placeholders across columns |
| Dashboards | 4 `StatCard` placeholders + chart/list block |
| Auth forms | No skeleton; buttons use spinner during submit |
| AI assistant | Typing dots bubble while awaiting reply |

Buttons/actions: spinner inside the button + `disabled`; never replace the label with a spinner only.

---

## 6. Empty States

All use `EmptyState` (icon, title, description, optional CTA):

| Scenario | Copy (title) | CTA |
| :--- | :--- | :--- |
| Empty cart | "Your cart is empty" | Browse shop → `/shop` |
| No products match filters | "No products found" | Clear filters |
| No products in store yet (manager) | "No products yet" | Add product |
| No orders (customer/manager/admin) | "No orders yet" | Customer: Browse shop; others: none |
| No transactions (admin) | "No transactions yet" | none |
| No stores/categories/users (admin) | "No stores yet" / "No categories yet" / "No users found" | Create action or clear filters |
| No search results in a list | "No results for '<query>'" | Clear search |
| AI: no recommendation match | Assistant text with fallback suggestions (server-provided) | none |

---

## 7. Validation, Error & Auth Failure States

- **API error envelope handling:** parse `success:false`, `errorCode`, `errors[]`. Field errors → inline; others → banner or toast.
- **Status-code map:**

| Status | UI treatment |
| :--- | :--- |
| `400` / `422` | Inline field/form errors; toast error if no field matches |
| `401` | One silent `POST /auth/refresh` attempt (API client); if it fails → redirect to `/login?redirect=<current path>` with info toast "Please sign in to continue"; clear client auth state |
| `403` | Page load → `/forbidden`; mutation → `toast.error(message)` (e.g., "You don't have permission to do that") |
| `404` | In-page not-found state with link back (product/order/store) |
| `409` | Conflict message inline or toast (e.g., stock/state conflict) |
| `429` | `toast.error("Too many requests — please wait a moment.")`; disable retry briefly |
| `500` / network | `ErrorState` with Retry on pages; `toast.error("Something went wrong. Please try again.")` on mutations |

- **Page-level errors never white-screen:** use Next.js `error.tsx` (global + per route group) with `ErrorState`, and `not-found.tsx` for 404.
- **Payment guidance text:** success page must show "Confirming payment…" until server state is `PAID`; cancelled page must never imply payment succeeded.
- **Optimistic UI is avoided for money/stock/order state.**

---

## 8. Sonner Toast Feedback

**Approach (same convention as WedPlan):** a single Sonner `<Toaster />` is mounted once in the root layout (shadcn `sonner` component); feature components import `toast` from `sonner` and call it directly — no custom toast implementation or parallel notification library. A tiny `lib/toast.ts` wrapper is optional and only centralises repeated copy/ids.

**Configuration:** `<Toaster position="top-right" richColors closeButton />`; success ~4s, error ~6s, dismissible; max ~3 visible; use `{ id }` to dedupe repeated errors from the same action. Include an `action` only when a real action exists (no fake undo).

| Event | Feedback |
| :--- | :--- |
| Add/update/remove cart item | `toast.success` ("Added to cart", "Cart updated", "Item removed"); failures `toast.error` |
| Clear cart | AlertDialog → `toast.success("Cart cleared")` |
| COD checkout placed | `toast.success("Order placed")` |
| Stripe redirect init failed | `toast.error("Could not start payment. Please try again.")` |
| Stripe success confirmed (server `PAID`) | `toast.success("Payment confirmed")` once, on the success page transition |
| Stripe cancelled/expired/failed | Page state + `toast.error("Payment was not completed")` where a fresh redirect lands |
| Login/logout/register | `toast.success("Welcome back", "Account created", "Signed out")` |
| Account deactivated / session expired | `toast.error("Your account has been deactivated…")` / info toast "Please sign in to continue" |
| Forgot/reset password | `toast.success` after request/success |
| Manager product/category/store/stock/order updates | `toast.success` on success; `toast.error` on failure |
| Admin store/category/user/manager mutations | `toast.success` / `toast.error` |
| Image upload failure | `toast.error("Image upload failed. Please try a smaller JPG, PNG or WebP file.")` |
| AI request failure / 429 | Inline assistant message + one `toast.error` for first failure |
| Form validation errors (client/server) | **Inline only** (no toast); optional form-level alert |
| Page load failures | **ErrorState + Retry** (no toast) |
| Destructive confirmations | **AlertDialog first**, toast after result |
| Payment success from redirect URL alone | **Never** — only after server reports `PAID` |

---

## 9. Motion Animations (`motion/react`)

One library only: import `motion`, `AnimatePresence`, `useReducedMotion` from `motion/react`. Use sparingly; animations must never block data or cause layout shift.

- **Tokens:** fast `0.15s`, base `0.25s`, slow `0.4s`; ease `[0.22, 1, 0.36, 1]`; translate distance 8–16px; stagger `0.03–0.05s`.
- **Reduced motion:** when `useReducedMotion()` is true (or CSS `prefers-reduced-motion`), disable transforms/autoplay; only instant or ≤0.15s opacity changes.
- **Where used:**

| Surface | Animation |
| :--- | :--- |
| Route transitions | `template.tsx` fade + 8px rise, 0.2s (simple enter only; no exit delays) |
| Hero slides | Crossfade/slide 0.4s between slides; respects autoplay pause/reduced-motion |
| Product grids | Staggered fade/rise on first load (cap 12 cards); card hover lift 2px + shadow |
| Buttons | `whileTap={{ scale: 0.98 }}`; no bounce |
| Cart badge | Keyed pop (`scale 1 → 1.15 → 1`) on count change |
| Cart/order list items | `AnimatePresence` height/opacity on add/remove (0.2s) |
| Drawers/sheets/dialogs | shadcn built-in transitions; optional Motion for assistant sheet content |
| Toasts | Sonner's built-in enter/exit |
| Skeletons | CSS `animate-pulse` only |

Do not animate tables row-by-row, money figures, page data loading, or scroll position.

---

## 10. Accessibility Checklist

- Semantic landmarks (`header`, `nav`, `main`, `footer`), one `h1` per page, logical heading order.
- All interactive elements are `button`/`a` (not clickable `div`), with visible `focus-visible` ring (`--ring`).
- Inputs always paired with `Label`, `aria-invalid` and `aria-describedby` for errors; error text not colour-only.
- Dialogs/Sheets focus-trapped with Escape close and focus return; destructive confirms label the action ("Cancel order", not just "OK").
- Images have meaningful `alt` (product name; decorative `alt=""`); icon-only buttons have `aria-label`.
- Colour contrast: body text `--foreground` on white; `--muted-foreground` ≥ 4.5:1 on white; primary button text white on `#15803D`; status conveyed by text label + colour.
- Touch targets ≥ 40px; mobile steppers/icon buttons spaced.
- Tables scroll horizontally on small screens instead of truncating critical fields.

---

## 11. Deadline Scope & Build Order

1. **P0 (must ship):** design tokens + layout shells; Home (3-slide hero, categories, featured, footer); Shop (filters/search/sort/pagination); Product details (protected); Cart; Checkout + COD + Stripe redirect + success/cancelled states; Auth pages; Customer orders/cancel; Manager dashboard/products/inventory/orders/store; Admin dashboard/users/stores/categories/orders/transactions; skeletons, empty/error states; Sonner toasts; basic Motion.
2. **P1 (if time):** AI assistant sheet polish, Motion stagger/hover refinements, value strip, quick-prompt chips, profile avatar upload once endpoint exists.
3. **Not in scope:** dark mode, reviews, wishlist, notifications, extra chart libraries, custom admin analytics builders.

**[Pending items affecting UI]:** delivery fee presentation (scope undecided — always display server value), cancellation/refund rule for paid Stripe `PENDING` orders, Stripe charge currency/BDT support, admin refund endpoint/partial refunds, manager product-listing endpoint, profile update endpoint, manager cancellation rule, and the route-guard verification mechanism (see [ROUTE_PROTECTION.md](../auth/ROUTE_PROTECTION.md)).
