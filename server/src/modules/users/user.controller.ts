import type { Request, Response } from "express";
import { parseInput } from "../../utils/validation.js";
import {
  listAdminUsers,
  updateUserRole,
  updateUserStatus,
} from "./user.service.js";
import {
  adminUserListQuerySchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
  userIdParamSchema,
} from "./user.validation.js";

export async function listAdminUsersHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    adminUserListQuerySchema,
    req.query,
    "Invalid user query parameters",
  );
  const data = await listAdminUsers(query);
  res.status(200).json({ success: true, data });
}

export async function updateUserRoleHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(userIdParamSchema, req.params, "Invalid user id");
  const { role } = parseInput(updateUserRoleSchema, req.body);
  const { user } = await updateUserRole(req.auth!.user.id, id, role);
  res.status(200).json({
    success: true,
    message: "User role updated successfully",
    data: { user },
  });
}

export async function updateUserStatusHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(userIdParamSchema, req.params, "Invalid user id");
  const input = parseInput(updateUserStatusSchema, req.body);
  const { user } = await updateUserStatus(req.auth!.user.id, id, input);
  res.status(200).json({
    success: true,
    message: "User status updated successfully",
    data: { user },
  });
}
