import type { Request, Response } from "express";
import { parseInput } from "../../utils/validation.js";
import {
  createProductForAdmin,
  createProductForManager,
  deleteProductForUser,
  getProductByIdForUser,
  listAdminProducts,
  listManagerProducts,
  listPublicProducts,
  updateProductForUser,
} from "./product.service.js";
import {
  adminCreateProductSchema,
  adminProductListQuerySchema,
  createProductSchema,
  managerProductListQuerySchema,
  productIdParamSchema,
  productListQuerySchema,
  updateProductSchema,
} from "./product.validation.js";

export async function listProductsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    productListQuerySchema,
    req.query,
    "Invalid product query parameters",
  );
  const data = await listPublicProducts(query);
  res.status(200).json({ success: true, data });
}

export async function getProductHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(
    productIdParamSchema,
    req.params,
    "Invalid product id",
  );
  const product = await getProductByIdForUser(id, req.auth!.user);
  res.status(200).json({ success: true, data: { product } });
}

export async function createProductHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = parseInput(createProductSchema, req.body);
  const { product } = await createProductForManager(req.auth!.user, input);
  res.status(201).json({
    success: true,
    message: "Product created successfully",
    data: { product },
  });
}

export async function updateProductHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(
    productIdParamSchema,
    req.params,
    "Invalid product id",
  );
  const input = parseInput(updateProductSchema, req.body);
  const { product } = await updateProductForUser(req.auth!.user, id, input);
  res.status(200).json({
    success: true,
    message: "Product updated successfully",
    data: { product },
  });
}

export async function deleteProductHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(
    productIdParamSchema,
    req.params,
    "Invalid product id",
  );
  const { message } = await deleteProductForUser(req.auth!.user, id);
  res.status(200).json({ success: true, message, data: { message } });
}

export async function listAdminProductsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    adminProductListQuerySchema,
    req.query,
    "Invalid product query parameters",
  );
  const data = await listAdminProducts(query);
  res.status(200).json({ success: true, data });
}

export async function listManagerProductsHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    managerProductListQuerySchema,
    req.query,
    "Invalid product query parameters",
  );
  const data = await listManagerProducts(req.auth!.user, query);
  res.status(200).json({ success: true, data });
}

export async function createAdminProductHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = parseInput(adminCreateProductSchema, req.body);
  const { product } = await createProductForAdmin(input);
  res.status(201).json({
    success: true,
    message: "Product created successfully",
    data: { product },
  });
}
