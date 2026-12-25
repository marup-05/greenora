import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware.js";
import {
  addWishlistItemHandler,
  getWishlistHandler,
  removeWishlistItemHandler,
} from "./wishlist.controller.js";

export const wishlistRouter = Router();

wishlistRouter.use(requireAuth, requireRole("CUSTOMER"));
wishlistRouter.get("/", getWishlistHandler);
wishlistRouter.post("/items", addWishlistItemHandler);
wishlistRouter.delete("/items/:productId", removeWishlistItemHandler);
