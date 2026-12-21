import { Router } from "express";
import {
  requireAuth,
  requireManagerStore,
  requireRole,
} from "../../middlewares/auth.middleware.js";
import {
  createStoreHandler,
  getAdminStoreHandler,
  getManagerStoreHandler,
  getStoreHandler,
  listAdminStoresHandler,
  listStoresHandler,
  updateManagerStoreHandler,
  updateStoreHandler,
} from "./store.controller.js";

export const storesRouter = Router();

storesRouter.get("/", listStoresHandler);
storesRouter.get("/:id", getStoreHandler);

export const adminStoresRouter = Router();

adminStoresRouter.use(requireAuth, requireRole("ADMIN"));
adminStoresRouter.get("/", listAdminStoresHandler);
adminStoresRouter.post("/", createStoreHandler);
adminStoresRouter.get("/:id", getAdminStoreHandler);
adminStoresRouter.patch("/:id", updateStoreHandler);

export const managerStoreRouter = Router();

managerStoreRouter.use(
  requireAuth,
  requireRole("MANAGER"),
  requireManagerStore,
);
managerStoreRouter.get("/", getManagerStoreHandler);
managerStoreRouter.patch("/", updateManagerStoreHandler);
