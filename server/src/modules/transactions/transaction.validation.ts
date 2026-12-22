import { z } from "zod";

export const TRANSACTION_STATUSES = [
  "UNPAID",
  "PENDING",
  "PAID",
  "FAILED",
  "CANCELLED",
  "EXPIRED",
  "REFUND_PENDING",
  "REFUNDED",
] as const;

export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export const PAYMENT_METHODS = ["COD", "STRIPE"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const adminTransactionListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  status: z.enum(TRANSACTION_STATUSES).optional(),
  method: z.enum(PAYMENT_METHODS).optional(),
  search: z.string().trim().max(100).optional(),
});

export type AdminTransactionListQuery = z.infer<
  typeof adminTransactionListQuerySchema
>;
