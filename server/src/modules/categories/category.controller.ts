import type { Request, Response } from "express";
import { AppError } from "../../utils/app-error.js";
import { getOptionalSessionUser } from "../../utils/session.js";
import { parseInput } from "../../utils/validation.js";
import {
  createCategory,
  deleteCategory,
  listAdminCategories,
  listCategories,
  updateCategory,
} from "./category.service.js";
import {
  adminCategoryListQuerySchema,
  categoryIdParamSchema,
  categoryListQuerySchema,
  createCategorySchema,
  updateCategorySchema,
} from "./category.validation.js";

export async function listCategoriesHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    categoryListQuerySchema,
    req.query,
    "Invalid category query parameters",
  );

  const includeInactive = query.activeOnly === "false";

  if (includeInactive) {
    const user = await getOptionalSessionUser(req);
    if (!user || !user.isActive || user.role !== "ADMIN") {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Admin access is required to view inactive categories",
      );
    }
  }

  const data = await listCategories(!includeInactive);
  res.status(200).json({ success: true, data });
}

export async function listAdminCategoriesHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const query = parseInput(
    adminCategoryListQuerySchema,
    req.query,
    "Invalid category query parameters",
  );
  const data = await listAdminCategories(query);
  res.status(200).json({ success: true, data });
}

export async function createCategoryHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const input = parseInput(createCategorySchema, req.body);
  const { category } = await createCategory(input);
  res.status(201).json({
    success: true,
    message: "Category created successfully",
    data: { category },
  });
}

export async function updateCategoryHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(
    categoryIdParamSchema,
    req.params,
    "Invalid category id",
  );
  const input = parseInput(updateCategorySchema, req.body);
  const { category } = await updateCategory(id, input);
  res.status(200).json({
    success: true,
    message: "Category updated successfully",
    data: { category },
  });
}

export async function deleteCategoryHandler(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = parseInput(
    categoryIdParamSchema,
    req.params,
    "Invalid category id",
  );
  const { message } = await deleteCategory(id);
  res.status(200).json({ success: true, message, data: { message } });
}
