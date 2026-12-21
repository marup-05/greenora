import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware.js";
import {
  listAdminUsersHandler,
  updateUserRoleHandler,
  updateUserStatusHandler,
} from "./user.controller.js";

export const adminUsersRouter = Router();

adminUsersRouter.use(requireAuth, requireRole("ADMIN"));
adminUsersRouter.get("/", listAdminUsersHandler);
adminUsersRouter.patch("/:id/role", updateUserRoleHandler);
adminUsersRouter.patch("/:id/status", updateUserStatusHandler);
