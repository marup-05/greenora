import {
  Schema,
  model,
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";

export const ORDER_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "READY_FOR_DELIVERY",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_PAYMENT_STATUSES = [
  "UNPAID",
  "PENDING",
  "PAID",
  "FAILED",
  "CANCELLED",
  "REFUND_PENDING",
  "REFUNDED",
] as const;
export type OrderPaymentStatus = (typeof ORDER_PAYMENT_STATUSES)[number];

const orderItemSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: [true, "Order item product is required"],
    },
    productNameSnapshot: {
      type: String,
      required: [true, "Order item product name is required"],
      trim: true,
    },
    imageUrlSnapshot: {
      type: String,
      required: [true, "Order item image URL is required"],
      trim: true,
    },
    unitSnapshot: {
      type: String,
      required: [true, "Order item unit is required"],
      trim: true,
    },
    unitPrice: {
      type: Number,
      required: [true, "Order item unit price is required"],
      min: [0, "Unit price cannot be negative"],
    },
    discountPercent: {
      type: Number,
      required: true,
      default: 0,
      min: [0, "Discount cannot be negative"],
      max: [90, "Discount cannot exceed 90%"],
    },
    quantity: {
      type: Number,
      required: [true, "Order item quantity is required"],
      min: [1, "Quantity must be at least 1"],
      validate: {
        validator: (value: number) => Number.isInteger(value),
        message: "Quantity must be a whole number",
      },
    },
    lineTotal: {
      type: Number,
      required: [true, "Order item line total is required"],
      min: [0, "Line total cannot be negative"],
    },
  },
  { _id: false },
);

const deliveryInfoSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, "Delivery name is required"],
      trim: true,
      maxlength: [120, "Delivery name is too long"],
    },
    phone: {
      type: String,
      required: [true, "Delivery phone is required"],
      trim: true,
      maxlength: [30, "Delivery phone is too long"],
    },
    address: {
      type: String,
      required: [true, "Delivery address is required"],
      trim: true,
      maxlength: [500, "Delivery address is too long"],
    },
    note: {
      type: String,
      trim: true,
      maxlength: [500, "Delivery note is too long"],
      default: null,
    },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    orderNumber: {
      type: String,
      required: [true, "Order number is required"],
      trim: true,
    },
    checkoutGroupId: {
      type: Schema.Types.ObjectId,
      ref: "CheckoutGroup",
      required: [true, "Checkout group is required"],
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: [true, "Customer is required"],
    },
    storeId: {
      type: Schema.Types.ObjectId,
      ref: "Store",
      required: [true, "Store is required"],
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => Array.isArray(items) && items.length > 0,
        message: "Order must contain at least one item",
      },
    },
    subtotal: {
      type: Number,
      required: true,
      min: [0, "Subtotal cannot be negative"],
    },
    discountTotal: {
      type: Number,
      default: 0,
      min: [0, "Discount total cannot be negative"],
    },
    total: {
      type: Number,
      required: true,
      min: [0, "Order total cannot be negative"],
    },
    orderStatus: {
      type: String,
      enum: {
        values: ORDER_STATUSES,
        message: "Invalid order status",
      },
      default: "PENDING",
    },
    paymentStatus: {
      type: String,
      enum: {
        values: ORDER_PAYMENT_STATUSES,
        message: "Invalid payment status",
      },
      default: "PENDING",
    },
    deliveryInfo: {
      type: deliveryInfoSchema,
      required: true,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancelReason: {
      type: String,
      trim: true,
      maxlength: [300, "Cancel reason must be at most 300 characters"],
      default: null,
    },
  },
  { timestamps: true },
);

orderSchema.index({ orderNumber: 1 }, { unique: true });
orderSchema.index({ customerId: 1, createdAt: -1 });
orderSchema.index({ storeId: 1, orderStatus: 1, createdAt: -1 });
orderSchema.index({ checkoutGroupId: 1 });
orderSchema.index({ storeId: 1, paymentStatus: 1, createdAt: -1 });
orderSchema.index({ orderStatus: 1, paymentStatus: 1, createdAt: -1 });

export type Order = InferSchemaType<typeof orderSchema>;
export type OrderDocument = HydratedDocument<Order>;

export const OrderModel = model("Order", orderSchema);
