import {
  Schema,
  model,
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";

export const PAYMENT_METHODS = ["COD", "STRIPE"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = [
  "PENDING",
  "PAID",
  "FAILED",
  "CANCELLED",
  "EXPIRED",
  "REFUND_PENDING",
  "REFUNDED",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

const paymentSchema = new Schema(
  {
    checkoutGroupId: {
      type: Schema.Types.ObjectId,
      ref: "CheckoutGroup",
      required: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    method: {
      type: String,
      enum: {
        values: PAYMENT_METHODS,
        message: "Invalid payment method",
      },
      required: true,
    },
    transactionId: {
      type: String,
      required: true,
      trim: true,
    },
    stripeCheckoutSessionId: {
      type: String,
      trim: true,
      select: false,
    },
    stripePaymentIntentId: {
      type: String,
      trim: true,
    },
    sessionExpiresAt: {
      type: Date,
      default: null,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    failureReason: {
      type: String,
      trim: true,
      maxlength: [300, "Failure reason must be at most 300 characters"],
      default: null,
    },
    amount: {
      type: Number,
      required: true,
      min: [0, "Amount cannot be negative"],
    },
    currency: {
      type: String,
      default: "BDT",
      trim: true,
      uppercase: true,
    },
    status: {
      type: String,
      enum: {
        values: PAYMENT_STATUSES,
        message: "Invalid payment status",
      },
      default: "PENDING",
    },
    stripeEventId: {
      type: String,
      trim: true,
      default: null,
    },
  },
  { timestamps: true },
);

paymentSchema.index({ transactionId: 1 }, { unique: true });
paymentSchema.index({ checkoutGroupId: 1 });
paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index(
  { stripeCheckoutSessionId: 1 },
  {
    unique: true,
    partialFilterExpression: { stripeCheckoutSessionId: { $type: "string" } },
  },
);
paymentSchema.index(
  { stripePaymentIntentId: 1 },
  {
    unique: true,
    partialFilterExpression: { stripePaymentIntentId: { $type: "string" } },
  },
);

export type Payment = InferSchemaType<typeof paymentSchema>;
export type PaymentDocument = HydratedDocument<Payment>;

export const PaymentModel = model("Payment", paymentSchema);
