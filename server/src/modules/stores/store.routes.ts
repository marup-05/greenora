import { Router } from "express";
import {
  requireAuth,
  requireManagerStore,
  requireRole,
} from "../../middlewares/auth.middleware.js";
import {
  createManagerStoreHandler,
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

// Managers without a store may create their own store (no admin approval).
// This route must be registered before requireManagerStore so an unassigned
// manager can reach it.
managerStoreRouter.post(
  "/",
  requireAuth,
  requireRole("MANAGER"),
  createManagerStoreHandler,
);

managerStoreRouter.use(
  requireAuth,
  requireRole("MANAGER"),
  requireManagerStore,
);
managerStoreRouter.get("/", getManagerStoreHandler);
managerStoreRouter.patch("/", updateManagerStoreHandler);
