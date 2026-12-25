import type { Request, Response } from "express";
import { parseInput } from "../../utils/validation.js";
import {
  addWishlistItem,
  getCustomerWishlist,
  removeWishlistItem,
} from "./wishlist.service.js";
import {
  addWishlistItemSchema,
  wishlistProductIdParamSchema,
} from "./wishlist.validation.js";

export async function getWishlistHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const data = await getCustomerWishlist(req.auth!.user);
  res.status(200).json({ success: true, data });
}

export async function addWishlistItemHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = parseInput(
    addWishlistItemSchema,
    req.body,
    "Invalid wishlist item payload",
  );
  const data = await addWishlistItem(req.auth!.user, input);
  res.status(200).json({
    success: true,
    message: "Item added to wishlist",
    data,
  });
}

export async function removeWishlistItemHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { productId } = parseInput(
    wishlistProductIdParamSchema,
    req.params,
    "Invalid product id",
  );
  const data = await removeWishlistItem(req.auth!.user, productId);
  res.status(200).json({
    success: true,
    message: "Item removed from wishlist",
    data,
  });
}
