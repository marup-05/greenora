import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware.js";
import {
  createCategoryHandler,
  deleteCategoryHandler,
  listAdminCategoriesHandler,
  listCategoriesHandler,
  updateCategoryHandler,
} from "./category.controller.js";

export const categoriesRouter = Router();

categoriesRouter.get("/", listCategoriesHandler);

export const adminCategoriesRouter = Router();

adminCategoriesRouter.use(requireAuth, requireRole("ADMIN"));
adminCategoriesRouter.get("/", listAdminCategoriesHandler);
adminCategoriesRouter.post("/", createCategoryHandler);
adminCategoriesRouter.patch("/:id", updateCategoryHandler);
adminCategoriesRouter.delete("/:id", deleteCategoryHandler);
