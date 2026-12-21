import { z } from "zod";
import { AUTH_USER_ROLES } from "../../utils/auth-users.js";
import { objectIdSchema } from "../../utils/validation.js";

export const adminUserListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  role: z.enum(AUTH_USER_ROLES).optional(),
  isActive: z.enum(["true", "false"]).optional(),
  search: z.string().trim().max(100).optional(),
});

export const userIdParamSchema = z.object({
  id: objectIdSchema,
});

export const updateUserRoleSchema = z.object({
  role: z.enum(AUTH_USER_ROLES),
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export type AdminUserListQuery = z.infer<typeof adminUserListQuerySchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
