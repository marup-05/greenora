import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware.js";
import {
  addCartItemHandler,
  clearCartHandler,
  getCartHandler,
  removeCartItemHandler,
  updateCartItemHandler,
} from "./cart.controller.js";

export const cartRouter = Router();

cartRouter.use(requireAuth, requireRole("CUSTOMER"));
cartRouter.get("/", getCartHandler);
cartRouter.post("/items", addCartItemHandler);
cartRouter.patch("/items/:productId", updateCartItemHandler);
cartRouter.delete("/items/:productId", removeCartItemHandler);
cartRouter.delete("/", clearCartHandler);
