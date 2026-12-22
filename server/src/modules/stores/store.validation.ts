import { z } from "zod";
import { createSafeHttpUrlSchema, objectIdSchema } from "../../utils/validation.js";
import { STORE_STATUSES } from "../../models/store.model.js";

const imageUrlSchema = z
  .union([
    createSafeHttpUrlSchema("Image URL must be a valid URL"),
    z.literal(""),
    z.null(),
  ])
  .transform((value) => (value ? value : null));

const phoneSchema = z.union([
  z
    .string()
    .trim()
    .max(30, "Phone must be at most 30 characters")
    .regex(/^[0-9+\-()\s]*$/, "Phone contains invalid characters"),
  z.null(),
]);

export const storeIdParamSchema = z.object({
  id: objectIdSchema,
});

export const storeListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  search: z.string().trim().max(100).optional(),
});

export const adminStoreListQuerySchema = storeListQuerySchema.extend({
  status: z.enum(STORE_STATUSES).optional(),
});

export const createStoreSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Store name must be at least 2 characters")
    .max(100, "Store name must be at most 100 characters"),
  description: z
    .string()
    .trim()
    .max(1000, "Description must be at most 1000 characters")
    .optional(),
  address: z
    .string()
    .trim()
    .min(2, "Store address must be at least 2 characters")
    .max(250, "Store address must be at most 250 characters"),
  phone: phoneSchema.optional(),
  imageUrl: imageUrlSchema.optional(),
  managerId: objectIdSchema.nullable().optional(),
  status: z.enum(STORE_STATUSES).optional(),
});

export const updateStoreSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Store name must be at least 2 characters")
    .max(100, "Store name must be at most 100 characters")
    .optional(),
  description: z
    .string()
    .trim()
    .max(1000, "Description must be at most 1000 characters")
    .optional(),
  address: z
    .string()
    .trim()
    .min(2, "Store address must be at least 2 characters")
    .max(250, "Store address must be at most 250 characters")
    .optional(),
  phone: phoneSchema.optional(),
  imageUrl: imageUrlSchema.optional(),
  managerId: objectIdSchema.nullable().optional(),
  status: z.enum(STORE_STATUSES).optional(),
});

export const createManagerStoreSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Store name must be at least 2 characters")
    .max(100, "Store name must be at most 100 characters"),
  description: z
    .string()
    .trim()
    .max(1000, "Description must be at most 1000 characters")
    .optional(),
  address: z
    .string()
    .trim()
    .min(2, "Store address must be at least 2 characters")
    .max(250, "Store address must be at most 250 characters")
    .optional(),
  phone: phoneSchema.optional(),
  imageUrl: imageUrlSchema.optional(),
});

export const updateManagerStoreSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Store name must be at least 2 characters")
    .max(100, "Store name must be at most 100 characters")
    .optional(),
  description: z
    .string()
    .trim()
    .max(1000, "Description must be at most 1000 characters")
    .optional(),
  address: z
    .string()
    .trim()
    .min(2, "Store address must be at least 2 characters")
    .max(250, "Store address must be at most 250 characters")
    .optional(),
  phone: phoneSchema.optional(),
  imageUrl: imageUrlSchema.optional(),
});

export type StoreListQuery = z.infer<typeof storeListQuerySchema>;
export type AdminStoreListQuery = z.infer<typeof adminStoreListQuerySchema>;
export type CreateStoreInput = z.infer<typeof createStoreSchema>;
export type UpdateStoreInput = z.infer<typeof updateStoreSchema>;
export type CreateManagerStoreInput = z.infer<
  typeof createManagerStoreSchema
>;
export type UpdateManagerStoreInput = z.infer<
  typeof updateManagerStoreSchema
>;
