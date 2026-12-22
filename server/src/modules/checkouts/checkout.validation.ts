import { z } from "zod";
import { objectIdSchema } from "../../utils/validation.js";

export const checkoutItemSchema = z.object({
  productId: objectIdSchema,
  quantity: z.coerce
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(99, "Quantity cannot exceed 99"),
});

export const deliveryInfoSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(120, "Full name is too long"),
  phone: z
    .string()
    .trim()
    .min(6, "Enter a valid phone number")
    .max(30, "Phone number is too long"),
  address: z
    .string()
    .trim()
    .min(5, "Delivery address must be at least 5 characters")
    .max(500, "Delivery address is too long"),
  note: z
    .string()
    .trim()
    .max(500, "Delivery note must be at most 500 characters")
    .optional(),
});

export const createCheckoutSchema = z.object({
  items: z
    .array(checkoutItemSchema)
    .min(1, "Cart must contain at least one item")
    .max(50, "Too many items in one checkout"),
  deliveryInfo: deliveryInfoSchema,
  paymentMethod: z.enum(["STRIPE"]).default("STRIPE"),
});

export const checkoutGroupIdParamSchema = z.object({
  id: objectIdSchema,
});

export const createStripeSessionSchema = z.object({
  checkoutGroupId: objectIdSchema,
});

export const verifyStripeSessionSchema = z.object({
  checkoutGroupId: objectIdSchema,
  sessionId: z
    .string()
    .trim()
    .min(1, "Stripe session id is required")
    .max(255, "Stripe session id is too long"),
});

export type CreateCheckoutInput = z.infer<typeof createCheckoutSchema>;
