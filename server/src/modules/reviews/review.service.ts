import { Types, type QueryFilter } from "mongoose";
import type { AuthenticatedUser } from "../../middlewares/auth.middleware.js";
import { OrderModel } from "../../models/order.model.js";
import { ProductModel } from "../../models/product.model.js";
import { ReviewModel, type Review } from "../../models/review.model.js";
import { StoreModel } from "../../models/store.model.js";
import { AppError } from "../../utils/app-error.js";
import { findAuthUsersByIds, listAuthUsers } from "../../utils/auth-users.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { escapeRegex } from "../../utils/slug.js";
import type {
  AdminReviewListQuery,
  AdminUpdateReviewStatusInput,
  ProductReviewListQuery,
  ReviewPayloadInput,
} from "./review.validation.js";

interface LooseRecord {
  [key: string]: any;
}

interface RatingDistribution {
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
}

const REVIEW_SORT_MAP: Record<string, Record<string, 1 | -1>> = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  highest: { rating: -1, createdAt: -1 },
  lowest: { rating: 1, createdAt: -1 },
};

function toIso(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "string") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }
  return new Date().toISOString();
}

function serializeOwnReview(doc: LooseRecord) {
  return {
    id: String(doc._id),
    productId: String(doc.productId),
    rating: Number(doc.rating),
    comment: String(doc.comment ?? ""),
    status: String(doc.status ?? "PENDING"),
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  };
}

function serializePublicReview(
  doc: LooseRecord,
  usersMap: Awaited<ReturnType<typeof findAuthUsersByIds>>,
) {
  const customerId = String(doc.customerId);
  const user = usersMap.get(customerId);

  return {
    id: String(doc._id),
    productId: String(doc.productId),
    rating: Number(doc.rating),
    comment: String(doc.comment ?? ""),
    customer: {
      name: user?.name?.trim() || "Greenora Customer",
    },
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  };
}

export async function getProductReviewSummary(productId: Types.ObjectId) {
  const rows = await ReviewModel.aggregate<{ _id: number; count: number }>([
    { $match: { productId, status: "APPROVED" } },
    { $group: { _id: "$rating", count: { $sum: 1 } } },
  ]);

  const distribution: RatingDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let totalReviews = 0;
  let totalScore = 0;

  for (const row of rows) {
    const rating = Number(row._id);
    const count = Number(row.count ?? 0);
    if (
      Number.isInteger(rating) &&
      rating >= 1 &&
      rating <= 5
    ) {
      const key = rating as 1 | 2 | 3 | 4 | 5;
      distribution[key] = count;
      totalReviews += count;
      totalScore += key * count;
    }
  }

  return {
    averageRating:
      totalReviews > 0
        ? Math.round((totalScore / totalReviews) * 10) / 10
        : 0,
    totalReviews,
    distribution,
  };
}

async function hasPaidProductPurchase(
  customerId: Types.ObjectId,
  productId: Types.ObjectId,
): Promise<boolean> {
  const eligibleOrder = await OrderModel.exists({
    customerId,
    paymentStatus: "PAID",
    orderStatus: { $ne: "CANCELLED" },
    "items.productId": productId,
  });

  return Boolean(eligibleOrder);
}

async function assertProductExists(productId: Types.ObjectId): Promise<void> {
  const productExists = await ProductModel.exists({ _id: productId });
  if (!productExists) {
    throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
  }
}

async function assertProductPubliclyVisible(
  productId: Types.ObjectId,
): Promise<void> {
  const product = await ProductModel.findOne({ _id: productId, isActive: true })
    .select("storeId")
    .lean();
  if (!product) {
    throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
  }

  const storeIsActive = await StoreModel.exists({
    _id: product.storeId,
    status: "ACTIVE",
  });
  if (!storeIsActive) {
    throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found");
  }
}

export async function listProductReviews(
  productIdStr: string,
  query: ProductReviewListQuery,
) {
  const productId = new Types.ObjectId(productIdStr);
  await assertProductPubliclyVisible(productId);

  const filter: QueryFilter<Review> = {
    productId,
    status: "APPROVED",
  };
  const sort = REVIEW_SORT_MAP[query.sort] ?? REVIEW_SORT_MAP.newest;
  const skip = (query.page - 1) * query.limit;

  const [docs, totalItems, summary] = await Promise.all([
    ReviewModel.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(query.limit)
      .lean(),
    ReviewModel.countDocuments(filter),
    getProductReviewSummary(productId),
  ]);

  const usersMap = await findAuthUsersByIds(
    docs.map((doc) => String(doc.customerId)),
  );

  return {
    items: docs.map((doc) =>
      serializePublicReview(doc as unknown as LooseRecord, usersMap),
    ),
    summary,
    meta: buildPaginationMeta(totalItems, query.page, query.limit),
  };
}

export async function getMyProductReview(
  user: AuthenticatedUser,
  productIdStr: string,
) {
  const productId = new Types.ObjectId(productIdStr);
  await assertProductExists(productId);

  if (user.role !== "CUSTOMER") {
    return {
      review: null,
      eligibility: { hasPurchased: false, canReview: false },
    };
  }

  const customerId = new Types.ObjectId(user.id);

  const [ownReview, hasPurchased] = await Promise.all([
    ReviewModel.findOne({ productId, customerId }).lean(),
    hasPaidProductPurchase(customerId, productId),
  ]);

  return {
    review: ownReview
      ? serializeOwnReview(ownReview as unknown as LooseRecord)
      : null,
    eligibility: {
      hasPurchased,
      canReview: hasPurchased && !ownReview,
    },
  };
}

export async function createProductReview(
  user: AuthenticatedUser,
  productIdStr: string,
  input: ReviewPayloadInput,
) {
  const productId = new Types.ObjectId(productIdStr);
  const customerId = new Types.ObjectId(user.id);
  await assertProductExists(productId);

  const hasPurchased = await hasPaidProductPurchase(customerId, productId);
  if (!hasPurchased) {
    throw new AppError(
      403,
      "REVIEW_NOT_ELIGIBLE",
      "Only customers with a paid order for this product can leave a review.",
    );
  }

  const existing = await ReviewModel.exists({ productId, customerId });
  if (existing) {
    throw new AppError(
      409,
      "REVIEW_ALREADY_EXISTS",
      "You have already reviewed this product. You can edit your existing review instead.",
    );
  }

  try {
    const review = await ReviewModel.create({
      productId,
      customerId,
      rating: input.rating,
      comment: input.comment,
      status: "PENDING",
      moderatedBy: null,
      moderatedAt: null,
    });

    return {
      review: serializeOwnReview(review as unknown as LooseRecord),
    };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: unknown }).code === 11000
    ) {
      throw new AppError(
        409,
        "REVIEW_ALREADY_EXISTS",
        "You have already reviewed this product. You can edit your existing review instead.",
      );
    }
    throw error;
  }
}

export async function updateMyProductReview(
  user: AuthenticatedUser,
  productIdStr: string,
  input: ReviewPayloadInput,
) {
  const productId = new Types.ObjectId(productIdStr);
  const customerId = new Types.ObjectId(user.id);

  const hasPurchased = await hasPaidProductPurchase(customerId, productId);
  if (!hasPurchased) {
    throw new AppError(
      403,
      "REVIEW_NOT_ELIGIBLE",
      "Only customers with a paid order for this product can edit a review.",
    );
  }

  const updated = await ReviewModel.findOneAndUpdate(
    { productId, customerId },
    {
      $set: {
        rating: input.rating,
        comment: input.comment,
        status: "PENDING",
        moderatedBy: null,
        moderatedAt: null,
      },
    },
    { new: true },
  ).lean();

  if (!updated) {
    throw new AppError(
      404,
      "REVIEW_NOT_FOUND",
      "You have not reviewed this product yet.",
    );
  }

  return {
    review: serializeOwnReview(updated as unknown as LooseRecord),
  };
}

export async function deleteMyProductReview(
  user: AuthenticatedUser,
  productIdStr: string,
) {
  const productId = new Types.ObjectId(productIdStr);
  const customerId = new Types.ObjectId(user.id);

  const deleted = await ReviewModel.findOneAndDelete({
    productId,
    customerId,
  }).lean();

  if (!deleted) {
    throw new AppError(
      404,
      "REVIEW_NOT_FOUND",
      "You have not reviewed this product yet.",
    );
  }

  return { message: "Review deleted successfully" };
}

async function serializeAdminReviews(docs: LooseRecord[]) {
  if (docs.length === 0) {
    return [];
  }

  const customerIds = docs.map((doc) => String(doc.customerId));
  const productObjectIds = Array.from(
    new Set(docs.map((doc) => String(doc.productId))),
  )
    .filter((id) => Types.ObjectId.isValid(id))
    .map((id) => new Types.ObjectId(id));

  const [usersMap, products] = await Promise.all([
    findAuthUsersByIds(customerIds),
    ProductModel.find({ _id: { $in: productObjectIds } })
      .select("name imageUrl")
      .lean(),
  ]);

  const productMap = new Map(
    products.map((product) => [
      String(product._id),
      product as unknown as LooseRecord,
    ]),
  );

  return docs.map((doc) => {
    const customerId = String(doc.customerId);
    const productId = String(doc.productId);
    const user = usersMap.get(customerId);
    const product = productMap.get(productId);

    return {
      id: String(doc._id),
      productId,
      product: product
        ? {
            id: productId,
            name: String(product.name ?? ""),
            imageUrl:
              typeof product.imageUrl === "string" ? product.imageUrl : null,
          }
        : null,
      customer: {
        id: customerId,
        name: user?.name ?? null,
        email: user?.email ?? null,
      },
      rating: Number(doc.rating),
      comment: String(doc.comment ?? ""),
      status: String(doc.status ?? "PENDING"),
      moderatedAt: doc.moderatedAt ? toIso(doc.moderatedAt) : null,
      createdAt: toIso(doc.createdAt),
      updatedAt: toIso(doc.updatedAt),
    };
  });
}

export async function listAdminReviews(query: AdminReviewListQuery) {
  const filter: QueryFilter<Review> = {};

  if (query.status) {
    filter.status = query.status;
  }
  if (query.rating) {
    filter.rating = query.rating;
  }
  if (query.productId) {
    filter.productId = new Types.ObjectId(query.productId);
  }

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    const [matchingProducts, matchingUsers] = await Promise.all([
      ProductModel.find({ name: pattern }).select("_id").limit(100).lean(),
      listAuthUsers({
        page: 1,
        limit: 100,
        role: "CUSTOMER",
        search: query.search,
      }),
    ]);

    const productIds = matchingProducts.map(
      (product) => new Types.ObjectId(String(product._id)),
    );
    const customerIds = matchingUsers.users
      .map((user) => user.id)
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));

    filter.$or = [
      { comment: pattern },
      ...(productIds.length > 0
        ? [{ productId: { $in: productIds } }]
        : []),
      ...(customerIds.length > 0
        ? [{ customerId: { $in: customerIds } }]
        : []),
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, totalItems] = await Promise.all([
    ReviewModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    ReviewModel.countDocuments(filter),
  ]);

  const items = await serializeAdminReviews(
    docs as unknown as LooseRecord[],
  );

  return {
    items,
    meta: buildPaginationMeta(totalItems, query.page, query.limit),
  };
}

export async function updateAdminReviewStatus(
  admin: AuthenticatedUser,
  reviewId: string,
  input: AdminUpdateReviewStatusInput,
) {
  const updated = await ReviewModel.findOneAndUpdate(
    {
      _id: reviewId,
      updatedAt: new Date(input.expectedUpdatedAt),
    },
    {
      $set: {
        status: input.status,
        moderatedBy: Types.ObjectId.isValid(admin.id)
          ? new Types.ObjectId(admin.id)
          : null,
        moderatedAt: new Date(),
      },
    },
    { new: true },
  ).lean();

  if (!updated) {
    const reviewExists = await ReviewModel.exists({ _id: reviewId });
    if (!reviewExists) {
      throw new AppError(404, "REVIEW_NOT_FOUND", "Review not found");
    }
    throw new AppError(
      409,
      "REVIEW_MODIFIED",
      "This review was changed after you loaded it. Refresh and review the latest content before moderating.",
    );
  }

  const [review] = await serializeAdminReviews([
    updated as unknown as LooseRecord,
  ]);

  return { review };
}

export async function deleteAdminReview(reviewId: string) {
  const deleted = await ReviewModel.findByIdAndDelete(reviewId).lean();
  if (!deleted) {
    throw new AppError(404, "REVIEW_NOT_FOUND", "Review not found");
  }

  return { message: "Review deleted successfully" };
}
