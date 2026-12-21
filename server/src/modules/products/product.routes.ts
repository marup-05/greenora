import { Router } from "express";
import {
  requireAuth,
  requireManagerStore,
  requireRole,
} from "../../middlewares/auth.middleware.js";
import {
  createAdminProductHandler,
  createProductHandler,
  deleteProductHandler,
  getProductHandler,
  listAdminProductsHandler,
  listProductsHandler,
  updateProductHandler,
} from "./product.controller.js";

export const productsRouter = Router();

productsRouter.get("/", listProductsHandler);
productsRouter.get("/:id", requireAuth, getProductHandler);
productsRouter.post(
  "/",
  requireAuth,
  requireRole("MANAGER"),
  requireManagerStore,
  createProductHandler,
);
productsRouter.patch(
  "/:id",
  requireAuth,
  requireRole("MANAGER", "ADMIN"),
  updateProductHandler,
);
productsRouter.delete(
  "/:id",
  requireAuth,
  requireRole("MANAGER", "ADMIN"),
  deleteProductHandler,
);

export const adminProductsRouter = Router();

adminProductsRouter.use(requireAuth, requireRole("ADMIN"));
adminProductsRouter.get("/", listAdminProductsHandler);
adminProductsRouter.post("/", createAdminProductHandler);
