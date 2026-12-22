import { Router } from "express";
import {
  requireAuth,
  requireManagerStore,
  requireRole,
} from "../../middlewares/auth.middleware.js";
import {
  cancelCustomerOrderHandler,
  getCustomerOrderHandler,
  getManagerOrderHandler,
  listCustomerOrdersHandler,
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

export const customerOrdersRouter = Router();

customerOrdersRouter.use(requireAuth, requireRole("CUSTOMER"));
customerOrdersRouter.get("/me", listCustomerOrdersHandler);
customerOrdersRouter.get("/:id", getCustomerOrderHandler);
customerOrdersRouter.patch("/:id/cancel", cancelCustomerOrderHandler);
