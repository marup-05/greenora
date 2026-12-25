import { Types } from "mongoose";
import type { AuthenticatedUser } from "../../middlewares/auth.middleware.js";
import { ProductModel } from "../../models/product.model.js";
import { WishlistModel } from "../../models/wishlist.model.js";
import { AppError } from "../../utils/app-error.js";
import type { AddWishlistItemInput } from "./wishlist.validation.js";

const WISHLIST_PRODUCT_POPULATE = [
  { path: "categoryId", select: "name slug imageUrl isActive" },
  { path: "storeId", select: "name slug imageUrl status address" },
];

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

async function buildWishlistResponse(customerId: Types.ObjectId) {
  const wishlistDoc = await WishlistModel.findOne({ customerId }).lean();
  const rawItems = wishlistDoc?.items ?? [];

  if (rawItems.length === 0) {
    return {
      wishlist: {
        customerId: customerId.toString(),
        items: [] as LooseRecord[],
        totalItems: 0,
        updatedAt: wishlistDoc?.updatedAt
          ? wishlistDoc.updatedAt.toISOString()
          : null,
      },
    };
  }

  const productIds = rawItems.map(
    (item) => new Types.ObjectId(item.productId),
  );
  const products = await ProductModel.find({
    _id: { $in: productIds },
    isActive: true,
  })
    .select("-__v")
    .populate(WISHLIST_PRODUCT_POPULATE)
    .lean();

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  const orderedItems: LooseRecord[] = [];
  const validRawItems: Array<{ productId: Types.ObjectId }> = [];
  const seenProductIds = new Set<string>();
  let pruned = false;

  for (const raw of rawItems) {
    const prodIdStr = raw.productId.toString();
    const product = productMap.get(prodIdStr);
    const storeRef = product?.storeId as unknown;

    if (
      seenProductIds.has(prodIdStr) ||
      !product ||
      !storeRef ||
      typeof storeRef !== "object" ||
      (storeRef as LooseRecord).status !== "ACTIVE"
    ) {
      pruned = true;
      continue;
    }

    seenProductIds.add(prodIdStr);
    validRawItems.push({ productId: product._id });
    orderedItems.push(serializeProduct(product as LooseRecord));
  }

  if (pruned) {
    await WishlistModel.updateOne(
      { customerId },
      { $set: { items: validRawItems } },
    );
  }

  return {
    wishlist: {
      customerId: customerId.toString(),
      items: orderedItems,
      totalItems: orderedItems.length,
      updatedAt: wishlistDoc?.updatedAt
        ? wishlistDoc.updatedAt.toISOString()
        : new Date().toISOString(),
    },
  };
}

export async function getCustomerWishlist(user: AuthenticatedUser) {
  const customerId = new Types.ObjectId(user.id);
  return buildWishlistResponse(customerId);
}

export async function addWishlistItem(
  user: AuthenticatedUser,
  input: AddWishlistItemInput,
) {
  const customerId = new Types.ObjectId(user.id);
  const productId = new Types.ObjectId(input.productId);

  const product = await ProductModel.findOne({
    _id: productId,
    isActive: true,
  })
    .select({ _id: 1, storeId: 1 })
    .populate({ path: "storeId", select: "name status" })
    .lean();

  if (!product) {
    throw new AppError(
      404,
      "PRODUCT_NOT_FOUND",
      "Product not found or unavailable.",
    );
  }

  const storeRef = product.storeId as unknown;
  const storeIsActive =
    storeRef &&
    typeof storeRef === "object" &&
    (storeRef as LooseRecord).status === "ACTIVE";

  if (!storeIsActive) {
    throw new AppError(
      400,
      "STORE_UNAVAILABLE",
      "This product's store is currently unavailable.",
    );
  }

  const existing = await WishlistModel.findOne({ customerId })
    .select({ items: 1 })
    .lean();
  const alreadyWishlisted =
    existing?.items.some(
      (item) => item.productId.toString() === productId.toString(),
    ) ?? false;

  if (!alreadyWishlisted) {
    await WishlistModel.updateOne(
      { customerId },
      {
        $push: {
          items: {
            $each: [{ productId }],
            $position: 0,
          },
        },
      },
      { upsert: true },
    );
  }

  return buildWishlistResponse(customerId);
}

export async function removeWishlistItem(
  user: AuthenticatedUser,
  productIdStr: string,
) {
  const customerId = new Types.ObjectId(user.id);
  const productId = new Types.ObjectId(productIdStr);

  await WishlistModel.updateOne(
    { customerId },
    { $pull: { items: { productId } } },
  );

  return buildWishlistResponse(customerId);
}
