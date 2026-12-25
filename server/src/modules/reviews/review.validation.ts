import { z } from "zod";
import { REVIEW_STATUSES } from "../../models/review.model.js";
import { objectIdSchema } from "../../utils/validation.js";

export const REVIEW_SORTS = ["newest", "oldest", "highest", "lowest"] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];

const ratingSchema = z
  .number()
  .int("Rating must be a whole number")
  .min(1, "Rating must be at least 1")
  .max(5, "Rating cannot exceed 5");

const commentSchema = z
  .string()
  .trim()
  .min(3, "Review must be at least 3 characters")
  .max(1000, "Review must be at most 1000 characters");

export const reviewProductParamsSchema = z.object({
  productId: objectIdSchema,
});

export const reviewPayloadSchema = z.object({
  rating: ratingSchema,
  comment: commentSchema,
});

export const productReviewListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(5),
  sort: z.enum(REVIEW_SORTS).default("newest"),
});

export const adminReviewListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(REVIEW_STATUSES).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  productId: objectIdSchema.optional(),
  search: z.string().trim().max(100).optional(),
});

export const adminUpdateReviewStatusSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  expectedUpdatedAt: z.iso.datetime({ offset: true }),
});

export const adminReviewIdParamSchema = z.object({
  id: objectIdSchema,
});

export type ReviewPayloadInput = z.infer<typeof reviewPayloadSchema>;
export type ProductReviewListQuery = z.infer<
  typeof productReviewListQuerySchema
>;
export type AdminReviewListQuery = z.infer<typeof adminReviewListQuerySchema>;
export type AdminUpdateReviewStatusInput = z.infer<
  typeof adminUpdateReviewStatusSchema
>;
