import { Router } from "express";
import {
  requireAuth,
  requireManagerStore,
  requireRole,
} from "../../middlewares/auth.middleware.js";
import {
  getAdminDashboardHandler,
  getCustomerDashboardHandler,
  getManagerDashboardHandler,
} from "./dashboard.controller.js";

export const dashboardsRouter = Router();

dashboardsRouter.get(
  "/customer",
  requireAuth,
  requireRole("CUSTOMER"),
  getCustomerDashboardHandler,
);

dashboardsRouter.get(
  "/admin",
  requireAuth,
  requireRole("ADMIN"),
  getAdminDashboardHandler,
);

dashboardsRouter.get(
  "/manager",
  requireAuth,
  requireRole("MANAGER"),
  requireManagerStore,
  getManagerDashboardHandler,
);
