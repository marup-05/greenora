import { Types, type QueryFilter } from "mongoose";
import { CategoryModel, type Category } from "../../models/category.model.js";
import { ProductModel } from "../../models/product.model.js";
import { AppError } from "../../utils/app-error.js";
import { escapeRegex, generateUniqueSlug } from "../../utils/slug.js";
import type {
  AdminCategoryListQuery,
  CreateCategoryInput,
  UpdateCategoryInput,
} from "./category.validation.js";

async function nextCategorySlug(
  name: string,
  excludeId?: string,
): Promise<string> {
  return generateUniqueSlug(name, async (slug) => {
    const filter: QueryFilter<Category> = { slug };
    if (excludeId) {
      filter._id = { $ne: new Types.ObjectId(excludeId) };
    }
    return Boolean(await CategoryModel.exists(filter));
  });
}

async function assertUniqueCategoryName(
  name: string,
  excludeId?: string,
): Promise<void> {
  const filter: QueryFilter<Category> = {
    name: new RegExp(`^${escapeRegex(name)}$`, "i"),
  };
  if (excludeId) {
    filter._id = { $ne: new Types.ObjectId(excludeId) };
  }

  const existing = await CategoryModel.exists(filter);
  if (existing) {
    throw new AppError(
      409,
      "DUPLICATE_CATEGORY",
      "A category with this name already exists",
    );
  }
}

export async function listCategories(activeOnly: boolean) {
  const filter: QueryFilter<Category> = activeOnly ? { isActive: true } : {};

  const items = await CategoryModel.find(filter)
    .sort({ name: 1 })
    .select("-__v")
    .lean();

  return { items };
}

export async function listAdminCategories(query: AdminCategoryListQuery) {
  const filter: QueryFilter<Category> = {};

  if (query.isActive !== undefined) {
    filter.isActive = query.isActive === "true";
  }

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ name: pattern }, { description: pattern }];
  }

  const items = await CategoryModel.find(filter)
    .sort({ createdAt: -1 })
    .select("-__v")
    .lean();

  return { items };
}

export async function createCategory(input: CreateCategoryInput) {
  await assertUniqueCategoryName(input.name);

  const slug = await nextCategorySlug(input.name);

  const category = await CategoryModel.create({
    name: input.name,
    slug,
    description: input.description ?? "",
    imageUrl: input.imageUrl,
    isActive: input.isActive ?? true,
  });

  return { category: category.toObject({ versionKey: false }) };
}

export async function updateCategory(
  id: string,
  input: UpdateCategoryInput,
) {
  const category = await CategoryModel.findById(id);
  if (!category) {
    throw new AppError(404, "CATEGORY_NOT_FOUND", "Category not found");
  }

  if (input.name !== undefined && input.name !== category.name) {
    await assertUniqueCategoryName(input.name, id);
    category.name = input.name;
    category.slug = await nextCategorySlug(input.name, id);
  }
  if (input.description !== undefined) {
    category.description = input.description;
  }
  if (input.imageUrl !== undefined) {
    category.imageUrl = input.imageUrl;
  }
  if (input.isActive !== undefined) {
    category.isActive = input.isActive;
  }

  await category.save();

  return { category: category.toObject({ versionKey: false }) };
}

export async function deleteCategory(id: string) {
  const category = await CategoryModel.findById(id);
  if (!category) {
    throw new AppError(404, "CATEGORY_NOT_FOUND", "Category not found");
  }

  const productCount = await ProductModel.countDocuments({ categoryId: id });

  if (productCount > 0) {
    if (category.isActive) {
      category.isActive = false;
      await category.save();
    }

    return {
      message:
        "Category has products and was deactivated instead of being deleted",
    };
  }

  await category.deleteOne();
  return { message: "Category deleted successfully" };
}
