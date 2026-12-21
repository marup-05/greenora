import { z } from "zod";
import { objectIdSchema } from "../../utils/validation.js";

const categoryNameSchema = z
  .string()
  .trim()
  .min(2, "Category name must be at least 2 characters")
  .max(60, "Category name must be at most 60 characters");

const categoryDescriptionSchema = z
  .string()
  .trim()
  .max(500, "Description must be at most 500 characters");

const categoryImageSchema = z
  .string()
  .trim()
  .url("Category image URL must be a valid URL")
  .max(2048, "Image URL is too long");

export const categoryIdParamSchema = z.object({
  id: objectIdSchema,
});

export const categoryListQuerySchema = z.object({
  activeOnly: z.enum(["true", "false"]).default("true"),
});

export const adminCategoryListQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  isActive: z.enum(["true", "false"]).optional(),
});

export const createCategorySchema = z.object({
  name: categoryNameSchema,
  description: categoryDescriptionSchema.optional(),
  imageUrl: categoryImageSchema,
  isActive: z.boolean().optional(),
});

export const updateCategorySchema = z.object({
  name: categoryNameSchema.optional(),
  description: categoryDescriptionSchema.optional(),
  imageUrl: categoryImageSchema.optional(),
  isActive: z.boolean().optional(),
});

export type CategoryListQuery = z.infer<typeof categoryListQuerySchema>;
export type AdminCategoryListQuery = z.infer<
  typeof adminCategoryListQuerySchema
>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
