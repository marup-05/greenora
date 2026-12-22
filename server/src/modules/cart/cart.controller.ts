import type { Request, Response } from "express";
import { parseInput } from "../../utils/validation.js";
import {
  addCartItem,
  clearCustomerCart,
  getCustomerCart,
  removeCartItem,
  updateCartItemQuantity,
} from "./cart.service.js";
import {
  addCartItemSchema,
  cartProductIdParamSchema,
  updateCartItemSchema,
} from "./cart.validation.js";

export async function getCartHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const data = await getCustomerCart(req.auth!.user);
  res.status(200).json({ success: true, data });
}

export async function addCartItemHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = parseInput(
    addCartItemSchema,
    req.body,
    "Invalid cart item payload",
  );
  const data = await addCartItem(req.auth!.user, input);
  res.status(200).json({
    success: true,
    message: "Item added to cart",
    data,
  });
}

export async function updateCartItemHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { productId } = parseInput(
    cartProductIdParamSchema,
    req.params,
    "Invalid product id",
  );
  const input = parseInput(
    updateCartItemSchema,
    req.body,
    "Invalid quantity",
  );
  const data = await updateCartItemQuantity(req.auth!.user, productId, input);
  res.status(200).json({
    success: true,
    message: "Cart item updated",
    data,
  });
}

export async function removeCartItemHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { productId } = parseInput(
    cartProductIdParamSchema,
    req.params,
    "Invalid product id",
  );
  const data = await removeCartItem(req.auth!.user, productId);
  res.status(200).json({
    success: true,
    message: "Item removed from cart",
    data,
  });
}

export async function clearCartHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const data = await clearCustomerCart(req.auth!.user);
  res.status(200).json({
    success: true,
    message: data.message,
    data,
  });
}
