# Greenora – Database Schema & Indexing Specification

**Database:** MongoDB Atlas (via Mongoose ODM in `server/`)  
**Related Docs:** [REQUIREMENTS.md](../requirements/REQUIREMENTS.md) | [GREENORA_ARCHITECTURE.md](../architecture/GREENORA_ARCHITECTURE.md) | [API.md](../api/API.md) | [WORKFLOWS.md](../workflows/WORKFLOWS.md)

---

## 1. Conventions
- All primary keys are MongoDB `ObjectId` (`_id`).
- All collections use `timestamps: true` (`createdAt`, `updatedAt`) unless noted otherwise.
- Monetary values are stored as `Number` (BDT, `>= 0`), computed strictly server-side.
- Email addresses are stored trimmed and lowercased (`lowercase: true, trim: true`).

---

## 2. Collections & Schemas

### 2.1 `users`
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | PK | |
| `name` | `String` | `required`, `trim`, `minlength: 2`, `maxlength: 80` | |
| `email` | `String` | `required`, `unique`, `lowercase`, `trim` | Normalized email |
| `passwordHash` | `String` | `nullable` (`select: false`) | Required for email/password accounts; `null` for Google-only accounts |
| `googleId` | `String` | `nullable`, `unique` (sparse) | Set on Google OAuth sign-in |
| `authProviders` | `[String]` | `enum: ['LOCAL', 'GOOGLE']`, `default: ['LOCAL']` | Supports account linking by email |
| `image` | `String` | `nullable` | ImgBB or Google avatar URL |
| `role` | `String` | `enum: ['CUSTOMER', 'MANAGER', 'ADMIN']`, `default: 'CUSTOMER'` | Canonical RBAC roles |
| `isActive` | `Boolean` | `default: true` | Admin can deactivate accounts |
| `storeId` | `ObjectId` | `ref: 'Store'`, `nullable`, `default: null` | Required when `role === 'MANAGER'` |
| `refreshTokenHash` | `String` | `nullable`, `select: false` | Hashed active refresh token for rotation/logout |
| `createdAt`, `updatedAt` | `Date` | Auto | |

**Indexes:**
- `{ email: 1 }` (`unique: true`)
- `{ googleId: 1 }` (`unique: true, sparse: true`)
- `{ role: 1, isActive: 1 }`
- `{ storeId: 1 }` (`sparse: true`)

---

### 2.2 `passwordResetTokens`
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | PK | |
| `userId` | `ObjectId` | `ref: 'User'`, `required` | |
| `tokenHash` | `String` | `required`, `unique` | SHA-256 hash of single-use reset token |
| `expiresAt` | `Date` | `required` | E.g., `now + 15 minutes` |
| `usedAt` | `Date` | `nullable`, `default: null` | Prevents reuse |
| `createdAt` | `Date` | Auto | |

**Indexes:**
- `{ tokenHash: 1 }` (`unique: true`)
- `{ expiresAt: 1 }` (`expireAfterSeconds: 0` — MongoDB TTL auto-cleanup)
- `{ userId: 1 }`

---

### 2.3 `stores`
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | PK | |
| `name` | `String` | `required`, `trim`, `minlength: 2`, `maxlength: 100` | |
| `slug` | `String` | `required`, `unique`, `lowercase`, `trim` | URL-safe store slug |
| `description` | `String` | `trim`, `maxlength: 1000`, `default: ''` | |
| `address` | `String` | `required`, `trim`, `maxlength: 250` | |
| `phone` | `String` | `trim`, `nullable` | |
| `imageUrl` | `String` | `nullable` | ImgBB URL |
| `managerId` | `ObjectId` | `ref: 'User'`, `nullable`, `default: null` | Assigned by Admin |
| `status` | `String` | `enum: ['PENDING', 'ACTIVE', 'INACTIVE']`, `default: 'ACTIVE'` | Only `ACTIVE` stores appear in public Shop |
| `createdAt`, `updatedAt` | `Date` | Auto | |

**Indexes:**
- `{ slug: 1 }` (`unique: true`)
- `{ status: 1 }`
- `{ managerId: 1 }` (`sparse: true`)

---

### 2.4 `categories`
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | PK | |
| `name` | `String` | `required`, `trim`, `unique`, `minlength: 2`, `maxlength: 60` | |
| `slug` | `String` | `required`, `unique`, `lowercase`, `trim` | |
| `description` | `String` | `trim`, `maxlength: 500`, `default: ''` | |
| `imageUrl` | `String` | `required` | ImgBB URL |
| `isActive` | `Boolean` | `default: true` | |
| `createdAt`, `updatedAt` | `Date` | Auto | |

**Indexes:**
- `{ slug: 1 }` (`unique: true`)
- `{ isActive: 1, name: 1 }`

---

### 2.5 `products`
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | PK | |
| `name` | `String` | `required`, `trim`, `minlength: 2`, `maxlength: 140` | |
| `slug` | `String` | `required`, `unique`, `lowercase`, `trim` | |
| `description` | `String` | `required`, `trim`, `maxlength: 2000` | |
| `tags` | `[String]` | `default: []` | Lowercased trimmed keywords for search & AI |
| `categoryId` | `ObjectId` | `ref: 'Category'`, `required` | |
| `storeId` | `ObjectId` | `ref: 'Store'`, `required` | Owning store |
| `imageUrl` | `String` | `required` | ImgBB URL |
| `price` | `Number` | `required`, `min: 0.01` | Base unit price |
| `discountPercent` | `Number` | `default: 0`, `min: 0`, `max: 90` | Percentage discount |
| `effectivePrice` | `Number` | `required`, `min: 0` | Server-computed `price * (1 - discountPercent / 100)` for fast sorting/filtering |
| `unit` | `String` | `required`, `trim`, `maxlength: 30` | e.g., `1 kg`, `500 g`, `1 L`, `12 pcs` |
| `stock` | `Number` | `required`, `min: 0`, `default: 0` | Integer >= 0 |
| `lowStockThreshold` | `Number` | `default: 5`, `min: 0` | Used for Manager low-stock KPIs |
| `isActive` | `Boolean` | `default: true` | Soft-hide without breaking historical orders |
| `createdAt`, `updatedAt` | `Date` | Auto | |

**Indexes:**
- `{ slug: 1 }` (`unique: true`)
- `{ isActive: 1, categoryId: 1, effectivePrice: 1 }` (Shop filter + price sort)
- `{ isActive: 1, storeId: 1, createdAt: -1 }` (Store filter + newest sort)
- `{ isActive: 1, stock: 1 }` (`inStock` filter & low-stock aggregations)
- Text index: `{ name: 'text', description: 'text', tags: 'text' }` (Keyword search & Gemini catalogue retrieval)

---

### 2.6 `carts`
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | PK | |
| `customerId` | `ObjectId` | `ref: 'User'`, `required`, `unique` | One cart per customer |
| `items` | `[CartItemSchema]` | `default: []` | Subdocuments below |
| `updatedAt` | `Date` | Auto | |

**`CartItemSchema`:**
- `productId`: `ObjectId` (`ref: 'Product'`, `required`)
- `storeId`: `ObjectId` (`ref: 'Store'`, `required`)
- `quantity`: `Number` (`required`, `min: 1`, integer)
- `unitPriceSnapshot`: `Number` (`required`, `min: 0`) — informational only; revalidated on checkout

**Indexes:**
- `{ customerId: 1 }` (`unique: true`)

---

### 2.7 `checkoutGroups`
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | PK | |
| `customerId` | `ObjectId` | `ref: 'User'`, `required` | |
| `orderIds` | `[ObjectId]` | `ref: 'Order'`, `required` | Child per-store orders |
| `paymentMethod` | `String` | `enum: ['COD', 'STRIPE']`, `required` | |
| `paymentId` | `ObjectId` | `ref: 'Payment'`, `nullable`, `default: null` | |
| `status` | `String` | `enum: ['PENDING', 'PARTIAL', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'FAILED']`, `default: 'PENDING'` | Group lifecycle |
| `deliveryFee` | `Number` | `default: 0`, `min: 0` | **Assumption:** Flat delivery fee per `checkoutGroup` (configurable env/constant) |
| `grandTotal` | `Number` | `required`, `min: 0` | Sum of child order totals + `deliveryFee` |
| `currency` | `String` | `default: 'BDT'` | |
| `deliveryInfo` | `Object` | `{ name, phone, address, note? }` (`required`) | |
| `createdAt`, `updatedAt` | `Date` | Auto | |

**Indexes:**
- `{ customerId: 1, createdAt: -1 }`
- `{ paymentId: 1 }` (`sparse: true`)

---

### 2.8 `orders`
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | PK | |
| `orderNumber` | `String` | `required`, `unique` | Human-readable ID (e.g., `GRN-20261218-XXXX`) |
| `checkoutGroupId` | `ObjectId` | `ref: 'CheckoutGroup'`, `required` | |
| `customerId` | `ObjectId` | `ref: 'User'`, `required` | |
| `storeId` | `ObjectId` | `ref: 'Store'`, `required` | Scoped to one store |
| `items` | `[OrderItemSchema]` | `required`, `minlength: 1` | Snapshot items below |
| `subtotal` | `Number` | `required`, `min: 0` | Before discounts |
| `discountTotal` | `Number` | `default: 0`, `min: 0` | |
| `total` | `Number` | `required`, `min: 0` | `subtotal - discountTotal` |
| `orderStatus` | `String` | `enum: ['PENDING', 'CONFIRMED', 'PROCESSING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']`, `default: 'PENDING'` | |
| `paymentStatus` | `String` | `enum: ['UNPAID', 'PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUND_PENDING', 'REFUNDED']`, `default: 'PENDING'` | |
| `deliveryInfo` | `Object` | `{ name, phone, address, note? }` (`required`) | |
| `cancelledAt` | `Date` | `nullable` | |
| `cancelReason` | `String` | `nullable`, `maxlength: 300` | |
| `createdAt`, `updatedAt` | `Date` | Auto | |

**`OrderItemSchema`:**
- `productId`: `ObjectId` (`ref: 'Product'`, `required`)
- `productNameSnapshot`: `String` (`required`)
- `imageUrlSnapshot`: `String` (`required`)
- `unitSnapshot`: `String` (`required`)
- `unitPrice`: `Number` (`required`, `min: 0`)
- `discountPercent`: `Number` (`required`, `min: 0`, `max: 90`)
- `quantity`: `Number` (`required`, `min: 1`)
- `lineTotal`: `Number` (`required`, `min: 0`)

**Indexes:**
- `{ orderNumber: 1 }` (`unique: true`)
- `{ customerId: 1, createdAt: -1 }`
- `{ storeId: 1, orderStatus: 1, createdAt: -1 }`
- `{ checkoutGroupId: 1 }`
- `{ orderStatus: 1, paymentStatus: 1, createdAt: -1 }` (Admin aggregations)

---

### 2.9 `payments`
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | PK | |
| `checkoutGroupId` | `ObjectId` | `ref: 'CheckoutGroup'`, `required` | |
| `customerId` | `ObjectId` | `ref: 'User'`, `required` | |
| `method` | `String` | `enum: ['COD', 'STRIPE']`, `required` | |
| `transactionId` | `String` | `required`, `unique` | Internal server-generated reference (`GRN-TXN-...`); stable across Stripe retries |
| `stripeCheckoutSessionId` | `String` | `nullable`, `select: false`; unique partial index on string values | Stripe Checkout Session ID (`cs_...`); required when `method === 'STRIPE'`, omitted for COD |
| `stripePaymentIntentId` | `String` | `nullable`; unique partial index on string values | Stripe PaymentIntent ID (`pi_...`); set on verified completion; required for refunds |
| `sessionExpiresAt` | `Date` | `nullable` | Stripe Checkout Session expiry; decides session reuse vs. replacement |
| `paidAt` | `Date` | `nullable` | Set on verified `checkout.session.completed` (paid) or `async_payment_succeeded` |
| `failureReason` | `String` | `nullable`, `maxlength: 300` | e.g., `ASYNC_PAYMENT_FAILED`, `SESSION_EXPIRED` |
| `amount` | `Number` | `required`, `min: 0` | Must match `checkoutGroup.grandTotal`; verified against Stripe `amount_total` on webhook |
| `currency` | `String` | `default: 'BDT'` | Charge currency pending Stripe account support confirmation (see REQUIREMENTS Section 7) |
| `status` | `String` | `enum: ['PENDING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUND_PENDING', 'REFUNDED']`, `default: 'PENDING'` | Online: `PENDING → PAID \| FAILED \| EXPIRED`, then `REFUND_PENDING → REFUNDED`; COD status handling remains as documented in `WORKFLOWS.md` |
| `stripeEventId` | `String` | `nullable` | Last Stripe event ID that changed this payment (audit link) |
| `createdAt`, `updatedAt` | `Date` | Auto | |

**Indexes:**
- `{ transactionId: 1 }` (`unique: true`)
- `{ checkoutGroupId: 1 }`
- `{ status: 1, createdAt: -1 }`
- `{ stripeCheckoutSessionId: 1 }` (`unique: true, partialFilterExpression: { stripeCheckoutSessionId: { $type: 'string' } }`) — omit the field (do not store `null`) until set, so multiple COD payments never collide
- `{ stripePaymentIntentId: 1 }` (`unique: true, partialFilterExpression: { stripePaymentIntentId: { $type: 'string' } }`)

> **Stripe amount rule:** All monetary fields stay stored as BDT decimals. When creating the Checkout Session, the backend converts server-calculated totals to the currency minor unit (e.g., `Math.round(amount * 100)` for 2-decimal currencies). The webhook handler verifies `session.amount_total` equals the server-calculated `checkoutGroup.grandTotal` in minor units before marking anything `PAID`. No card data is ever stored.

---

### 2.10 `transactions`
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | PK | |
| `paymentId` | `ObjectId` | `ref: 'Payment'`, `required` | |
| `checkoutGroupId` | `ObjectId` | `ref: 'CheckoutGroup'`, `required` | |
| `customerId` | `ObjectId` | `ref: 'User'`, `required` | |
| `transactionId` | `String` | `required` | Matches `payments.transactionId` |
| `method` | `String` | `enum: ['COD', 'STRIPE']`, `required` | |
| `type` | `String` | `enum: ['PAYMENT', 'REFUND']`, `default: 'PAYMENT'` | |
| `stripeObjectId` | `String` | `nullable` | Stripe Checkout Session, PaymentIntent or Refund ID for audit reconciliation |
| `amount` | `Number` | `required`, `min: 0` | |
| `status` | `String` | `enum: ['PENDING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUND_PENDING', 'REFUNDED']`, `required` | |
| `createdAt` | `Date` | Auto | Immutable audit log |

**Indexes:**
- `{ transactionId: 1, createdAt: -1 }`
- `{ status: 1, method: 1, createdAt: -1 }`
- `{ paymentId: 1 }`
- `{ stripeObjectId: 1 }` (`sparse: true`)

---

### 2.11 `stripeWebhookEvents`
| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | PK | |
| `eventId` | `String` | `required`, `unique` | Stripe event ID (`evt_...`) — idempotency key |
| `type` | `String` | `required` | e.g., `checkout.session.completed`, `checkout.session.expired` |
| `status` | `String` | `enum: ['PROCESSED', 'IGNORED', 'FAILED']`, `required` | Outcome of handling |
| `checkoutGroupId` | `ObjectId` | `ref: 'CheckoutGroup'`, `nullable` | Resolved from `client_reference_id` / metadata |
| `processedAt` | `Date` | `nullable` | When handling completed |
| `failureReason` | `String` | `nullable`, `maxlength: 300` | For duplicate/out-of-order/manual reconciliation |
| `createdAt` | `Date` | Auto | |

**Indexes:**
- `{ eventId: 1 }` (`unique: true`) — duplicate Stripe deliveries are detected by unique-key conflict and acknowledged without re-applying state
- `{ type: 1, createdAt: -1 }`
- `{ checkoutGroupId: 1 }`
