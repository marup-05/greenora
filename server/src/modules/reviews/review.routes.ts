import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware.js";
import {
  createProductReviewHandler,
  deleteAdminReviewHandler,
  deleteMyProductReviewHandler,
  getMyProductReviewHandler,
  listAdminReviewsHandler,
  listProductReviewsHandler,
  updateAdminReviewStatusHandler,
  updateMyProductReviewHandler,
} from "./review.controller.js";

// Mounted under /products/:productId/reviews, so parent params must be merged.
export const productReviewsRouter = Router({ mergeParams: true });

productReviewsRouter.get("/", listProductReviewsHandler);
productReviewsRouter.get("/me", requireAuth, getMyProductReviewHandler);
productReviewsRouter.post(
  "/",
  requireAuth,
  requireRole("CUSTOMER"),
  createProductReviewHandler,
);
productReviewsRouter.patch(
  "/me",
  requireAuth,
  requireRole("CUSTOMER"),
  updateMyProductReviewHandler,
);
productReviewsRouter.delete(
  "/me",
  requireAuth,
  requireRole("CUSTOMER"),
  deleteMyProductReviewHandler,
);

export const adminReviewsRouter = Router();

adminReviewsRouter.use(requireAuth, requireRole("ADMIN"));
adminReviewsRouter.get("/", listAdminReviewsHandler);
adminReviewsRouter.patch("/:id/status", updateAdminReviewStatusHandler);
adminReviewsRouter.delete("/:id", deleteAdminReviewHandler);
