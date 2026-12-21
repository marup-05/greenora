import { Router } from "express";
import {
  requireAuth,
  requireManagerStore,
  requireRole,
} from "../../middlewares/auth.middleware.js";
import { getManagerDashboardHandler } from "./dashboard.controller.js";

export const dashboardsRouter = Router();

dashboardsRouter.get(
  "/manager",
  requireAuth,
  requireRole("MANAGER"),
  requireManagerStore,
  getManagerDashboardHandler,
);
