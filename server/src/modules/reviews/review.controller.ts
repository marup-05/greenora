import type { Request, Response } from "express";
import { parseInput } from "../../utils/validation.js";
import {
  createProductReview,
  deleteAdminReview,
  deleteMyProductReview,
  getMyProductReview,
  listAdminReviews,
  listProductReviews,
  updateAdminReviewStatus,
  updateMyProductReview,
} from "./review.service.js";
import {
  adminReviewIdParamSchema,
  adminReviewListQuerySchema,
  adminUpdateReviewStatusSchema,
  productReviewListQuerySchema,
  reviewPayloadSchema,
  reviewProductParamsSchema,
} from "./review.validation.js";

export async function listProductReviewsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { productId } = parseInput(
    reviewProductParamsSchema,
    req.params,
    "Invalid product id",
  );
  const query = parseInput(
    productReviewListQuerySchema,
    req.query,
    "Invalid review query parameters",
  );
  const data = await listProductReviews(productId, query);
  res.status(200).json({ success: true, data });
}

export async function getMyProductReviewHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { productId } = parseInput(
    reviewProductParamsSchema,
    req.params,
    "Invalid product id",
  );
  const data = await getMyProductReview(req.auth!.user, productId);
  res.status(200).json({ success: true, data });
}

export async function createProductReviewHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { productId } = parseInput(
    reviewProductParamsSchema,
    req.params,
    "Invalid product id",
  );
  const input = parseInput(
    reviewPayloadSchema,
    req.body,
    "Invalid review payload",
  );
  const data = await createProductReview(req.auth!.user, productId, input);
  res.status(201).json({
    success: true,
    message: "Review submitted and is awaiting moderation",
    data,
  });
}

export async function updateMyProductReviewHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { productId } = parseInput(
    reviewProductParamsSchema,
    req.params,
    "Invalid product id",
  );
  const input = parseInput(
    reviewPayloadSchema,
    req.body,
    "Invalid review payload",
  );
  const data = await updateMyProductReview(req.auth!.user, productId, input);
  res.status(200).json({
    success: true,
    message: "Review updated and is awaiting moderation",
    data,
  });
}

export async function deleteMyProductReviewHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { productId } = parseInput(
    reviewProductParamsSchema,
    req.params,
    "Invalid product id",
  );
  const data = await deleteMyProductReview(req.auth!.user, productId);
  res.status(200).json({
    success: true,
    message: "Review deleted successfully",
    data,
  });
}

export async function listAdminReviewsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    adminReviewListQuerySchema,
    req.query,
    "Invalid review query parameters",
  );
  const data = await listAdminReviews(query);
  res.status(200).json({ success: true, data });
}

export async function updateAdminReviewStatusHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(
    adminReviewIdParamSchema,
    req.params,
    "Invalid review id",
  );
  const input = parseInput(
    adminUpdateReviewStatusSchema,
    req.body,
    "Invalid review status payload",
  );
  const data = await updateAdminReviewStatus(req.auth!.user, id, input);
  res.status(200).json({
    success: true,
    message: "Review status updated",
    data,
  });
}

export async function deleteAdminReviewHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(
    adminReviewIdParamSchema,
    req.params,
    "Invalid review id",
  );
  const data = await deleteAdminReview(id);
  res.status(200).json({
    success: true,
    message: "Review deleted successfully",
    data,
  });
}
