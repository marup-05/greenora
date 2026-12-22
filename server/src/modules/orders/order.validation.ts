import { z } from "zod";
import { ORDER_STATUSES } from "../../models/order.model.js";
import { objectIdSchema } from "../../utils/validation.js";

export const managerOrderListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  orderStatus: z.enum(ORDER_STATUSES).optional(),
  paymentStatus: z
    .enum([
      "UNPAID",
      "PENDING",
      "PAID",
      "FAILED",
      "CANCELLED",
      "REFUND_PENDING",
      "REFUNDED",
    ])
    .optional(),
  search: z.string().trim().max(100).optional(),
});

export const managerOrderIdParamSchema = z.object({
  id: objectIdSchema,
});

export const managerOrderStatusValues = [
  "CONFIRMED",
  "PROCESSING",
  "READY_FOR_DELIVERY",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;

export const updateManagerOrderStatusSchema = z.object({
  orderStatus: z.enum(managerOrderStatusValues),
  reason: z.string().trim().max(300).optional(),
});

export type ManagerOrderListQuery = z.infer<
  typeof managerOrderListQuerySchema
>;
export type UpdateManagerOrderStatusInput = z.infer<
  typeof updateManagerOrderStatusSchema
>;

export const customerOrderListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  orderStatus: z.enum(ORDER_STATUSES).optional(),
});

export const cancelCustomerOrderSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export type CustomerOrderListQuery = z.infer<
  typeof customerOrderListQuerySchema
>;
export type CancelCustomerOrderInput = z.infer<
  typeof cancelCustomerOrderSchema
>;
