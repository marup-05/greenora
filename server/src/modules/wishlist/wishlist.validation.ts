import { z } from "zod";
import { objectIdSchema } from "../../utils/validation.js";

export const addWishlistItemSchema = z.object({
  productId: objectIdSchema,
});

export const wishlistProductIdParamSchema = z.object({
  productId: objectIdSchema,
});

export type AddWishlistItemInput = z.infer<typeof addWishlistItemSchema>;
