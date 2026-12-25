import { Types, type QueryFilter } from "mongoose";
import type { AuthenticatedUser } from "../../middlewares/auth.middleware.js";
import { CategoryModel } from "../../models/category.model.js";
import { ProductModel, type Product } from "../../models/product.model.js";
import { ReviewModel } from "../../models/review.model.js";
import { StoreModel } from "../../models/store.model.js";
import { AppError } from "../../utils/app-error.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { escapeRegex, generateUniqueSlug } from "../../utils/slug.js";
import { getAssignedStoreForManager } from "../stores/store.service.js";
import type {
  AdminCreateProductInput,
  AdminProductListQuery,
  CreateProductInput,
  ManagerProductListQuery,
  ProductListQuery,
  UpdateProductInput,
} from "./product.validation.js";

const PRODUCT_POPULATE = [
  { path: "categoryId", select: "name slug imageUrl isActive" },
  { path: "storeId", select: "name slug imageUrl status address" },
];

const SORT_MAP: Record<string, Record<string, 1 | -1>> = {
  newest: { createdAt: -1, _id: -1 },
  price_asc: { effectivePrice: 1, _id: 1 },
  price_desc: { effectivePrice: -1, _id: -1 },
  discount_desc: { discountPercent: -1, _id: -1 },
};

const MANAGER_SORT_MAP: Record<string, Record<string, 1 | -1>> = {
  ...SORT_MAP,
  name_asc: { name: 1, _id: 1 },
  stock_asc: { stock: 1, _id: 1 },
  stock_desc: { stock: -1, _id: -1 },
};

interface LooseRecord {
  [key: string]: any;
}

function serializeProduct(doc: LooseRecord): LooseRecord {
  const { __v: _ignored, ...rest } = doc;
  const categoryRef = rest.categoryId;
  const storeRef = rest.storeId;

  const category =
    categoryRef &&
    typeof categoryRef === "object" &&
    !(categoryRef instanceof Types.ObjectId)
      ? categoryRef
      : null;
  const store =
    storeRef &&
    typeof storeRef === "object" &&
    !(storeRef instanceof Types.ObjectId)
      ? storeRef
      : null;

  return {
    ...rest,
    categoryId: category ? category._id : categoryRef,
    storeId: store ? store._id : storeRef,
    category,
    store,
  };
}

function normalizeTags(tags?: string[]): string[] {
  if (!tags) {
    return [];
  }

  const normalized = tags
    .map((tag) => tag.trim().toLowerCase())
    .filter((tag) => tag.length > 0);

  return Array.from(new Set(normalized));
}

async function populatedProductById(id: string): Promise<LooseRecord> {
  const doc = await ProductModel.findById(id)
    .select("-__v")
    .populate(PRODUCT_POPULATE)
    .lean();

  if (!doc) {
    throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
  }

  return serializeProduct(doc as LooseRecord);
}

async function nextProductSlug(
  name: string,
  excludeId?: string,
): Promise<string> {
  return generateUniqueSlug(name, async (slug) => {
    const filter: QueryFilter<Product> = { slug };
    if (excludeId) {
      filter._id = { $ne: new Types.ObjectId(excludeId) };
    }
    return Boolean(await ProductModel.exists(filter));
  });
}

async function assertCategoryAvailable(
  categoryId: string,
  requireActive: boolean,
): Promise<void> {
  const category = await CategoryModel.findById(categoryId)
    .select("_id isActive")
    .lean();

  if (!category || (requireActive && !category.isActive)) {
    throw new AppError(
      400,
      "INVALID_CATEGORY",
      "Selected category was not found or is inactive",
    );
  }
}

async function assertStoreExists(storeId: string): Promise<void> {
  const store = await StoreModel.findById(storeId).select("_id").lean();
  if (!store) {
    throw new AppError(400, "INVALID_STORE", "Selected store was not found");
  }
}

function emptyProductResult(currentPage: number, limit: number) {
  return {
    items: [] as LooseRecord[],
    meta: {
      ...buildPaginationMeta(0, currentPage, limit),
      totalProducts: 0,
    },
  };
}

async function buildProductFilter(
  query: ProductListQuery | AdminProductListQuery,
  publicOnly: boolean,
): Promise<QueryFilter<Product> | null> {
  const filter: QueryFilter<Product> = {};

  if (publicOnly) {
    filter.isActive = true;

    if (query.storeId) {
      const activeStore = await StoreModel.exists({
        _id: query.storeId,
        status: "ACTIVE",
      });
      if (!activeStore) {
        return null;
      }
      filter.storeId = new Types.ObjectId(query.storeId);
    } else {
      const activeStoreIds = await StoreModel.find({ status: "ACTIVE" }).distinct(
        "_id",
      );
      if (activeStoreIds.length === 0) {
        return null;
      }
      filter.storeId = { $in: activeStoreIds };
    }
  } else {
    if ("isActive" in query && query.isActive !== undefined) {
      filter.isActive = query.isActive === "true";
    }
    if (query.storeId) {
      filter.storeId = new Types.ObjectId(query.storeId);
    }
  }

  if (query.search) {
    filter.name = new RegExp(escapeRegex(query.search), "i");
  }

  if (query.categoryId) {
    filter.categoryId = new Types.ObjectId(query.categoryId);
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const priceFilter: Record<string, number> = {};
    if (query.minPrice !== undefined) {
      priceFilter.$gte = query.minPrice;
    }
    if (query.maxPrice !== undefined) {
      priceFilter.$lte = query.maxPrice;
    }
    filter.effectivePrice = priceFilter;
  }

  if (query.inStock !== undefined) {
    filter.stock = query.inStock === "true" ? { $gt: 0 } : 0;
  }

  return filter;
}

async function getProductRatingsById(
  productIds: Types.ObjectId[],
): Promise<Map<string, { averageRating: number; reviewCount: number }>> {
  const ratings = new Map<
    string,
    { averageRating: number; reviewCount: number }
  >();

  if (productIds.length === 0) {
    return ratings;
  }

  const rows = await ReviewModel.aggregate<{
    _id: Types.ObjectId;
    averageRating: number;
    reviewCount: number;
  }>([
    {
      $match: {
        productId: { $in: productIds },
        status: "APPROVED",
      },
    },
    {
      $group: {
        _id: "$productId",
        averageRating: { $avg: "$rating" },
        reviewCount: { $sum: 1 },
      },
    },
  ]);

  for (const row of rows) {
    ratings.set(String(row._id), {
      averageRating: Math.round(Number(row.averageRating) * 10) / 10,
      reviewCount: Number(row.reviewCount ?? 0),
    });
  }

  return ratings;
}

async function runProductList(
  filter: QueryFilter<Product>,
  query: ProductListQuery | AdminProductListQuery,
  includeRatings = false,
) {
  const skip = (query.page - 1) * query.limit;
  const sort = SORT_MAP[query.sort] ?? SORT_MAP.newest;

  const [docs, totalProducts] = await Promise.all([
    ProductModel.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(query.limit)
      .select("-__v")
      .populate(PRODUCT_POPULATE)
      .lean(),
    ProductModel.countDocuments(filter),
  ]);

  const ratings = includeRatings
    ? await getProductRatingsById(
        docs.map((doc) => new Types.ObjectId(String(doc._id))),
      )
    : null;

  return {
    items: docs.map((doc) => {
      const product = serializeProduct(doc as LooseRecord);
      if (ratings) {
        const rating = ratings.get(String(doc._id));
        product.averageRating = rating?.averageRating ?? 0;
        product.reviewCount = rating?.reviewCount ?? 0;
      }
      return product;
    }),
    meta: {
      ...buildPaginationMeta(totalProducts, query.page, query.limit),
      totalProducts,
    },
  };
}

export async function listPublicProducts(query: ProductListQuery) {
  const filter = await buildProductFilter(query, true);
  if (!filter) {
    return emptyProductResult(query.page, query.limit);
  }
  return runProductList(filter, query, true);
}

export async function listAdminProducts(query: AdminProductListQuery) {
  const filter = await buildProductFilter(query, false);
  if (!filter) {
    return emptyProductResult(query.page, query.limit);
  }
  return runProductList(filter, query);
}

/**
 * Manager-scoped product listing for the assigned store, including inactive
 * products and inventory/stock filters. The storeId always comes from the
 * authenticated manager's verified store assignment, never from the query.
 */
export async function listManagerProducts(
  user: AuthenticatedUser,
  query: ManagerProductListQuery,
) {
  const store = await getAssignedStoreForManager(user.id, user.storeId, false);

  const filter: QueryFilter<Product> = {
    storeId: store._id,
  };

  if (query.search) {
    filter.name = new RegExp(escapeRegex(query.search), "i");
  }

  if (query.categoryId) {
    filter.categoryId = new Types.ObjectId(query.categoryId);
  }

  if (query.isActive !== undefined) {
    filter.isActive = query.isActive === "true";
  }

  if (query.stockStatus === "out_of_stock") {
    filter.stock = 0;
  } else if (query.stockStatus === "in_stock") {
    filter.stock = { $gt: 0 };
  } else if (query.stockStatus === "low_stock") {
    filter.stock = { $gt: 0 };
    filter.$expr = { $lte: ["$stock", "$lowStockThreshold"] };
  }

  const skip = (query.page - 1) * query.limit;
  const sort = MANAGER_SORT_MAP[query.sort] ?? MANAGER_SORT_MAP.newest;

  const [docs, totalProducts] = await Promise.all([
    ProductModel.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(query.limit)
      .select("-__v")
      .populate(PRODUCT_POPULATE)
      .lean(),
    ProductModel.countDocuments(filter),
  ]);

  return {
    items: docs.map((doc) => serializeProduct(doc as LooseRecord)),
    meta: {
      ...buildPaginationMeta(totalProducts, query.page, query.limit),
      totalProducts,
    },
  };
}

export async function getProductByIdForUser(
  id: string,
  user: AuthenticatedUser,
): Promise<LooseRecord> {
  const doc = await ProductModel.findById(id)
    .select("-__v")
    .populate(PRODUCT_POPULATE)
    .lean();

  if (!doc) {
    throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
  }

  const product = serializeProduct(doc as LooseRecord);
  const ratings = await getProductRatingsById([
    new Types.ObjectId(String(doc._id)),
  ]);
  const rating = ratings.get(String(doc._id));
  product.averageRating = rating?.averageRating ?? 0;
  product.reviewCount = rating?.reviewCount ?? 0;

  const storeIsActive = product.store?.status === "ACTIVE";
  const isPublicVisible = product.isActive === true && storeIsActive;

  if (!isPublicVisible) {
    const isAdmin = user.role === "ADMIN";
    const isOwningManager =
      user.role === "MANAGER" &&
      user.storeId !== null &&
      String(product.storeId) === user.storeId &&
      Types.ObjectId.isValid(user.id) &&
      Boolean(
        await StoreModel.exists({
          _id: product.storeId,
          managerId: new Types.ObjectId(user.id),
        }),
      );

    if (!isAdmin && !isOwningManager) {
      throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
    }
  }

  return product;
}

function buildProductPayload(input: CreateProductInput, storeId: string) {
  return {
    name: input.name,
    description: input.description,
    tags: normalizeTags(input.tags),
    categoryId: new Types.ObjectId(input.categoryId),
    storeId: new Types.ObjectId(storeId),
    imageUrl: input.imageUrl,
    price: input.price,
    discountPercent: input.discountPercent ?? 0,
    unit: input.unit,
    stock: input.stock ?? 0,
    lowStockThreshold: input.lowStockThreshold ?? 5,
    isActive: input.isActive ?? true,
  };
}

export async function createProductForManager(
  user: AuthenticatedUser,
  input: CreateProductInput,
) {
  const store = await getAssignedStoreForManager(user.id, user.storeId, true);
  await assertCategoryAvailable(input.categoryId, true);

  const slug = await nextProductSlug(input.name);
  const product = await ProductModel.create({
    ...buildProductPayload(input, store._id.toString()),
    slug,
  });

  return { product: await populatedProductById(product._id.toString()) };
}

export async function createProductForAdmin(input: AdminCreateProductInput) {
  await assertStoreExists(input.storeId);
  await assertCategoryAvailable(input.categoryId, false);

  const slug = await nextProductSlug(input.name);
  const product = await ProductModel.create({
    ...buildProductPayload(input, input.storeId),
    slug,
  });

  return { product: await populatedProductById(product._id.toString()) };
}

async function assertCanMutateProduct(
  user: AuthenticatedUser,
  product: { storeId: Types.ObjectId },
): Promise<void> {
  if (user.role === "ADMIN") {
    return;
  }

  if (user.role !== "MANAGER") {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to manage products",
    );
  }

  const store = await getAssignedStoreForManager(
    user.id,
    user.storeId,
    true,
  );

  if (product.storeId.toString() !== store._id.toString()) {
    throw new AppError(
      403,
      "STORE_ACCESS_DENIED",
      "You can only manage products in your assigned store",
    );
  }
}

export async function updateProductForUser(
  user: AuthenticatedUser,
  id: string,
  input: UpdateProductInput,
) {
  const product = await ProductModel.findById(id);
  if (!product) {
    throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
  }

  await assertCanMutateProduct(user, product);

  if (user.role === "MANAGER" && input.storeId !== undefined) {
    const assignedStoreId = user.storeId ?? "";
    if (input.storeId !== assignedStoreId) {
      throw new AppError(
        403,
        "STORE_ACCESS_DENIED",
        "Managers cannot move products to another store",
      );
    }
  }

  if (user.role === "ADMIN" && input.storeId !== undefined) {
    await assertStoreExists(input.storeId);
    product.storeId = new Types.ObjectId(input.storeId);
  }

  if (input.categoryId !== undefined) {
    await assertCategoryAvailable(input.categoryId, user.role === "MANAGER");
    product.categoryId = new Types.ObjectId(input.categoryId);
  }

  if (input.name !== undefined && input.name !== product.name) {
    product.name = input.name;
    product.slug = await nextProductSlug(input.name, id);
  }
  if (input.description !== undefined) {
    product.description = input.description;
  }
  if (input.tags !== undefined) {
    product.tags = normalizeTags(input.tags);
  }
  if (input.imageUrl !== undefined) product.imageUrl = input.imageUrl;
  if (input.price !== undefined) product.price = input.price;
  if (input.discountPercent !== undefined) {
    product.discountPercent = input.discountPercent;
  }
  if (input.unit !== undefined) product.unit = input.unit;
  if (input.stock !== undefined) product.stock = input.stock;
  if (input.lowStockThreshold !== undefined) {
    product.lowStockThreshold = input.lowStockThreshold;
  }
  if (input.isActive !== undefined) product.isActive = input.isActive;

  await product.save();

  return { product: await populatedProductById(product._id.toString()) };
}

export async function deleteProductForUser(
  user: AuthenticatedUser,
  id: string,
): Promise<{ message: string }> {
  const product = await ProductModel.findById(id);
  if (!product) {
    throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
  }

  if (user.role !== "ADMIN") {
    if (user.role !== "MANAGER") {
      throw new AppError(
        403,
        "FORBIDDEN",
        "You do not have permission to manage products",
      );
    }

    const store = await getAssignedStoreForManager(
      user.id,
      user.storeId,
      false,
    );

    if (product.storeId.toString() !== store._id.toString()) {
      throw new AppError(
        403,
        "STORE_ACCESS_DENIED",
        "You can only manage products in your assigned store",
      );
    }
  }

  product.isActive = false;
  await product.save();

  return { message: "Product deactivated successfully" };
}
