import {
  Schema,
  model,
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";

export const CHECKOUT_PAYMENT_METHODS = ["COD", "STRIPE"] as const;
export type CheckoutPaymentMethod = (typeof CHECKOUT_PAYMENT_METHODS)[number];

export const CHECKOUT_GROUP_STATUSES = [
  "PENDING",
  "PARTIAL",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "FAILED",
] as const;
export type CheckoutGroupStatus = (typeof CHECKOUT_GROUP_STATUSES)[number];

const checkoutDeliveryInfoSchema = new Schema(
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

const checkoutGroupSchema = new Schema(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: [true, "Customer is required"],
    },
    orderIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "Order" }],
      required: true,
      default: [],
    },
    paymentMethod: {
      type: String,
      enum: {
        values: CHECKOUT_PAYMENT_METHODS,
        message: "Invalid payment method",
      },
      required: true,
    },
    paymentId: {
      type: Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
    },
    status: {
      type: String,
      enum: {
        values: CHECKOUT_GROUP_STATUSES,
        message: "Invalid checkout group status",
      },
      default: "PENDING",
    },
    deliveryFee: {
      type: Number,
      default: 0,
      min: [0, "Delivery fee cannot be negative"],
    },
    grandTotal: {
      type: Number,
      required: true,
      min: [0, "Grand total cannot be negative"],
    },
    currency: {
      type: String,
      default: "BDT",
      trim: true,
      uppercase: true,
    },
    deliveryInfo: {
      type: checkoutDeliveryInfoSchema,
      required: true,
    },
  },
  { timestamps: true },
);

checkoutGroupSchema.index({ customerId: 1, createdAt: -1 });
checkoutGroupSchema.index({ paymentId: 1 }, { sparse: true });

export type CheckoutGroup = InferSchemaType<typeof checkoutGroupSchema>;
export type CheckoutGroupDocument = HydratedDocument<CheckoutGroup>;

export const CheckoutGroupModel = model("CheckoutGroup", checkoutGroupSchema);
