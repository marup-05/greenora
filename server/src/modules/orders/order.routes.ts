import { Router } from "express";
import {
  requireAuth,
  requireManagerStore,
  requireRole,
} from "../../middlewares/auth.middleware.js";
import {
  getManagerOrderHandler,
  listManagerOrdersHandler,
  updateManagerOrderStatusHandler,
} from "./order.controller.js";

export const managerOrdersRouter = Router();

managerOrdersRouter.use(
  requireAuth,
  requireRole("MANAGER"),
  requireManagerStore,
);
managerOrdersRouter.get("/", listManagerOrdersHandler);
managerOrdersRouter.get("/:id", getManagerOrderHandler);
managerOrdersRouter.patch("/:id/status", updateManagerOrderStatusHandler);
