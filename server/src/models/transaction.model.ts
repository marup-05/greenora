import {
  Schema,
  model,
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";
import { PAYMENT_METHODS, PAYMENT_STATUSES } from "./payment.model.js";

export const TRANSACTION_TYPES = ["PAYMENT", "REFUND"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

const transactionSchema = new Schema(
  {
    paymentId: {
      type: Schema.Types.ObjectId,
      ref: "Payment",
      required: true,
    },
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
    transactionId: {
      type: String,
      required: true,
      trim: true,
    },
    method: {
      type: String,
      enum: {
        values: PAYMENT_METHODS,
        message: "Invalid payment method",
      },
      required: true,
    },
    type: {
      type: String,
      enum: {
        values: TRANSACTION_TYPES,
        message: "Invalid transaction type",
      },
      default: "PAYMENT",
    },
    stripeObjectId: {
      type: String,
      trim: true,
      default: null,
    },
    amount: {
      type: Number,
      required: true,
      min: [0, "Amount cannot be negative"],
    },
    status: {
      type: String,
      enum: {
        values: PAYMENT_STATUSES,
        message: "Invalid transaction status",
      },
      required: true,
    },
  },
  { timestamps: true },
);

transactionSchema.index({ transactionId: 1, createdAt: -1 });
transactionSchema.index({ customerId: 1, createdAt: -1 });

export type Transaction = InferSchemaType<typeof transactionSchema>;
export type TransactionDocument = HydratedDocument<Transaction>;

export const TransactionModel = model("Transaction", transactionSchema);
