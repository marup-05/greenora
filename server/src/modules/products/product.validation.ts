import { z } from "zod";
import { objectIdSchema } from "../../utils/validation.js";

export const PRODUCT_SORTS = [
  "newest",
  "price_asc",
  "price_desc",
  "discount_desc",
] as const;

export const MANAGER_PRODUCT_SORTS = [
  ...PRODUCT_SORTS,
  "name_asc",
  "stock_asc",
  "stock_desc",
] as const;

export const MANAGER_STOCK_FILTERS = [
  "in_stock",
  "low_stock",
  "out_of_stock",
] as const;

const productNameSchema = z
  .string()
  .trim()
  .min(2, "Product name must be at least 2 characters")
  .max(140, "Product name must be at most 140 characters");

const productDescriptionSchema = z
  .string()
  .trim()
  .min(1, "Product description is required")
  .max(2000, "Description must be at most 2000 characters");

const productImageSchema = z
  .string()
  .trim()
  .url("Product image URL must be a valid URL")
  .max(2048, "Image URL is too long");

const priceSchema = z
  .number()
  .finite()
  .min(0.01, "Price must be greater than 0")
  .max(10000000, "Price is too large");

const discountSchema = z
  .number()
  .finite()
  .min(0, "Discount cannot be negative")
  .max(90, "Discount cannot exceed 90%");

const unitSchema = z
  .string()
  .trim()
  .min(1, "Unit is required")
  .max(30, "Unit must be at most 30 characters");

const stockSchema = z
  .number()
  .int("Stock must be a whole number")
  .min(0, "Stock cannot be negative");

const lowStockThresholdSchema = z
  .number()
  .int("Low stock threshold must be a whole number")
  .min(0, "Low stock threshold cannot be negative");

const tagsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, "Tag cannot be empty")
      .max(40, "Tag must be at most 40 characters"),
  )
  .max(20, "A product can have at most 20 tags");

const productListShape = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(8),
  search: z.string().trim().max(100).optional(),
  categoryId: objectIdSchema.optional(),
  storeId: objectIdSchema.optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  inStock: z.enum(["true", "false"]).optional(),
  sort: z.enum(PRODUCT_SORTS).default("newest"),
};

function hasValidPriceRange(data: {
  minPrice?: number;
  maxPrice?: number;
}): boolean {
  return (
    data.minPrice === undefined ||
    data.maxPrice === undefined ||
    data.minPrice <= data.maxPrice
  );
}

const priceRangeMessage = {
  message: "minPrice must be less than or equal to maxPrice",
  path: ["minPrice"],
};

export const productIdParamSchema = z.object({
  id: objectIdSchema,
});

export const productListQuerySchema = z
  .object(productListShape)
  .refine(hasValidPriceRange, priceRangeMessage);

export const adminProductListQuerySchema = z
  .object({
    ...productListShape,
    isActive: z.enum(["true", "false"]).optional(),
  })
  .refine(hasValidPriceRange, priceRangeMessage);

export const managerProductListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(8),
  search: z.string().trim().max(100).optional(),
  categoryId: objectIdSchema.optional(),
  isActive: z.enum(["true", "false"]).optional(),
  stockStatus: z.enum(MANAGER_STOCK_FILTERS).optional(),
  sort: z.enum(MANAGER_PRODUCT_SORTS).default("newest"),
});

export const createProductSchema = z.object({
  name: productNameSchema,
  description: productDescriptionSchema,
  tags: tagsSchema.optional(),
  categoryId: objectIdSchema,
  imageUrl: productImageSchema,
  price: priceSchema,
  discountPercent: discountSchema.optional(),
  unit: unitSchema,
  stock: stockSchema.optional(),
  lowStockThreshold: lowStockThresholdSchema.optional(),
  isActive: z.boolean().optional(),
  // Accepted for admin requests; managers always get their assigned store.
  storeId: objectIdSchema.optional(),
});

export const adminCreateProductSchema = createProductSchema.extend({
  storeId: objectIdSchema,
});

export const updateProductSchema = createProductSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required to update a product",
  });

export type ProductListQuery = z.infer<typeof productListQuerySchema>;
export type AdminProductListQuery = z.infer<
  typeof adminProductListQuerySchema
>;
export type ManagerProductListQuery = z.infer<
  typeof managerProductListQuerySchema
>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type AdminCreateProductInput = z.infer<
  typeof adminCreateProductSchema
>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
