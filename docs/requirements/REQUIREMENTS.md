# Greenora – Smart Grocery Marketplace: Requirements Specification

**Document Status:** Draft for Approval  
**Target Timeline:** 96-Hour Delivery Window  
**Scope:** Functional, Non-Functional, Challenge, Security, and Submission Requirements

---

## 1. Executive Summary & Constraints

**Greenora** is a multi-role smart grocery marketplace supporting **Admin**, **Store Manager**, and **Customer** workflows, featuring protected product details, dual payment processing (COD & SSLCommerz), backend-proxied ImgBB media uploads, MongoDB aggregation-powered analytics, and a Gemini AI assistant grounded in the live product catalogue.

### Delivery Constraint (96-Hour Deadline)
- All architecture, implementation, testing, and deployment must fit within **96 hours**.
- Scope must prioritize the critical path (Auth & RBAC → Catalogue, Search/Filter/Pagination & ImgBB → Cart, Checkout & Payments → Dashboards & Aggregations → Gemini AI → UI Polish & Deployment).
- Over-engineering must be avoided; unresolved architectural decisions (Section 7) must be locked before scaffolding begins.

---

## 2. User Roles & Access Control (RBAC)

| Role | Access Scope | Core Responsibilities |
| :--- | :--- | :--- |
| **Guest (Unauthenticated)** | Public Home, Public Shop, Auth pages | Browse Home & Shop; redirected to Login when accessing Product Details, returning to the intended product after login. |
| **Customer** | Public pages + Protected Customer routes | View Product Details, manage Cart, Checkout (COD / SSLCommerz), view Orders, cancel eligible Orders, use Gemini AI chatbot. |
| **Store Manager** | Store Manager dashboard & APIs | Manage assigned Store profile, Products, Inventory/stock levels, and Store Orders. |
| **Admin** | Admin dashboard & platform APIs | Manage Users, Stores, Categories, Transactions, and view platform-wide dynamic statistics. |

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
3. **Forgot Password:** Password reset request and recovery flow.
4. **Role-Based Access Control (RBAC):** Distinct permissions for Admin, Store Manager, and Customer.

#### C. Customer Workflows
1. **Shopping Cart:** Add, update quantity, remove items, and validate against available inventory.
2. **Checkout:** Collect delivery details, review order summary, and select payment method.
3. **Payment Methods:**
   - **Cash on Delivery (COD):** Create order directly with pending/COD payment state.
   - **SSLCommerz:** Initiate payment session, redirect to gateway, and handle success/fail/cancel/IPN callbacks with server-side validation.
4. **Orders & Cancellation:** View order history and order details; cancel eligible orders with appropriate stock/status updates.

#### D. Store Manager Workflows
1. **Store Management:** Manage store details/profile and operational status.
2. **Product Management:** Create, read, update, and delete/toggle store products with image uploads.
3. **Inventory Management:** Track and update product stock quantities; reflect out-of-stock/low-stock states.
4. **Order Management:** View orders belonging to the manager's store and update fulfillment statuses.

#### E. Admin Workflows
1. **User Management:** View users, manage roles/account statuses.
2. **Store Management:** Review, approve, and manage registered stores.
3. **Category Management:** Create, update, and manage product categories (including category images).
4. **Transaction Management:** Monitor payment transactions across COD and SSLCommerz.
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
   - All secrets (`MONGODB_URI`, Auth secrets, Google OAuth, SSLCommerz, Gemini API key, ImgBB API key) stored in server environment variables.
   - Server-side price, discount, and order total calculation (never trust client-submitted totals).
   - Input sanitization, CORS configuration, and protected API route authorization.
2. **Deployment:**
   - Live deployed frontend and backend connected to MongoDB Atlas.
   - Configured production callback URLs for Google OAuth and SSLCommerz.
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

| Criteria | Better Auth | Custom JWT (Access + Refresh / HTTP-only Cookie) |
| :--- | :--- | :--- |
| **Setup Speed (96h)** | Fast if using a supported TypeScript/Next.js + MongoDB adapter; steeper if debugging adapter/ESM quirks in a custom Express setup. | Predictable and explicit; zero magic, full control over Express/Node middleware and Mongoose models. |
| **Google OAuth** | Built-in provider support out of the box. | Requires manual OAuth2/Passport/Google token verification implementation. |
| **Forgot Password** | Built-in reset token workflows and hooks. | Requires manual token generation, hashing, expiry storage, and reset endpoint. |
| **RBAC & Custom Fields** | Supported via plugins/custom user fields (`role`), requires careful session typing. | Trivial: `role` and `storeId` embedded directly in user schema and JWT payload/session lookup. |
| **Redirect-Back Flow** | Supported via callback/redirect URLs. | Trivial: handled in frontend route guard (`state`/`redirect` query param) + standard login response. |
| **Debugging Risk** | Higher if version/adapter issues arise under tight deadline. | Low: standard `bcrypt` + `jsonwebtoken` + HTTP-only cookies is easy to trace. |
| **Architecture Fit** | Best if using **Next.js Full-Stack** or TypeScript backend with native Better Auth adapter. | Best if using **React SPA + separate Express/Node REST API**. |

**Preliminary Assessment:** The final choice depends on the selected application stack (see Section 7, Decision #1). If Next.js full-stack is chosen, **Better Auth** accelerates OAuth and password reset; if a decoupled React + Express API is chosen, **Custom JWT (HTTP-only cookies)** minimizes integration risk within 96 hours.

---

## 5. Non-Functional Requirements

- **Performance:** Backend pagination and indexed MongoDB fields (`category`, `storeId`, `price`, `createdAt`, text/regex search) to keep Shop queries fast.
- **Reliability:** Graceful fallback messages if Gemini AI or ImgBB experiences transient timeouts.
- **Maintainability:** Clean separation of routes, controllers, services, validation schemas, and database models.
- **Security:** Never expose `.env` files, API keys (ImgBB, Gemini, SSLCommerz, Auth secrets), or internal stack traces in production responses.

---

## 6. Key Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **96-Hour Time Crunch** | Incomplete challenge or AI features | Lock tech stack & schemas immediately; build vertical slices; defer Optional items. |
| **SSLCommerz Callback/IPN Issues** | Failed payment verification in local/prod | Use SSLCommerz Sandbox early; test with deployed backend URL or tunnel; verify transaction server-side via Validation API. |
| **Multi-Store Cart Complexity** | Ambiguous order splitting & manager views | Decide upfront whether a cart allows items from one store or multiple stores (see Section 7). |
| **Gemini AI Hallucinations** | Recommending non-existent products | Inject filtered MongoDB catalogue context into the prompt and instruct Gemini to cite only provided product IDs/names. |
| **ImgBB Upload Latency / Limits** | Slow product creation or failed uploads | Validate file type/size on both client and server (e.g., max 5MB, image MIME types) before proxying to ImgBB. |
| **Auth Integration Delays** | Blocks protected Product Details & RBAC | Finalize Better Auth vs. Custom JWT in Hour 1 based on chosen stack. |

---

## 7. Unresolved Decisions (Require Approval Before Proceeding)

Please confirm the following before architecture design and project scaffolding:

1. **Application Stack:**
   - Option A: Decoupled **React (Vite) + Express/Node.js + MongoDB (Mongoose)**
   - Option B: **Next.js (App Router) + MongoDB**
2. **Authentication Implementation (Challenge Decision):**
   - **Better Auth** vs. **Custom JWT** (ideally aligned with Decision #1).
3. **Multi-Store Cart & Order Behavior:**
   - Can a Customer add products from **multiple stores** into one checkout (splitting into sub-orders per store), or restrict cart/checkout to **one store at a time**?
4. **Forgot Password Delivery Mechanism:**
   - Real email delivery (e.g., Nodemailer/SMTP or Resend) vs. token-based reset flow suitable for demo/sandbox environments?
5. **Order Cancellation Policy:**
   - Which order statuses allow Customer cancellation (e.g., `pending` / `processing` only, before `shipped`)?
6. **Store Manager Onboarding:**
   - Can users register directly as Store Managers (pending Admin approval), or are Store Managers promoted/created by Admin?
7. **SSLCommerz & Third-Party Credentials:**
   - Confirmation that Sandbox credentials for SSLCommerz, Google OAuth, ImgBB, Gemini AI, and MongoDB Atlas are available.
