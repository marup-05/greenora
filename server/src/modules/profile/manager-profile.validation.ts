import { z } from "zod";

const profileImageSchema = z
  .union([
    z
      .string()
      .trim()
      .url("Profile image URL must be a valid URL")
      .max(2048, "Image URL is too long"),
    z.literal(""),
    z.null(),
  ])
  .transform((value) => (value ? value : null));

export const updateManagerProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(80, "Name must be at most 80 characters")
      .optional(),
    image: profileImageSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one profile field is required",
  });

export type UpdateManagerProfileInput = z.infer<
  typeof updateManagerProfileSchema
>;
