import { Types } from "mongoose";
import type { AuthenticatedUser } from "../../middlewares/auth.middleware.js";
import { CartModel } from "../../models/cart.model.js";
import { CategoryModel } from "../../models/category.model.js";
import { ProductModel } from "../../models/product.model.js";
import { StoreModel } from "../../models/store.model.js";
import { AppError } from "../../utils/app-error.js";
import type { AddCartItemInput, UpdateCartItemInput } from "./cart.validation.js";

function roundCurrency(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

export interface HydratedCartItem {
  productId: string;
  name: string;
  imageUrl: string;
  categoryName: string;
  unit: string;
  price: number;
  discountPercent: number;
  effectivePrice: number;
  stock: number;
  storeId: string;
  storeName: string;
  quantity: number;
  lineTotal: number;
  unitPriceSnapshot: number;
}

export interface CartStoreGroup {
  storeId: string;
  storeName: string;
  items: HydratedCartItem[];
  subtotal: number;
}

async function buildCartResponse(customerId: Types.ObjectId) {
  const cartDoc = await CartModel.findOne({ customerId }).lean();
  const rawItems = cartDoc?.items ?? [];

  if (rawItems.length === 0) {
    return {
      cart: {
        customerId: customerId.toString(),
        items: [] as HydratedCartItem[],
        totalItems: 0,
        updatedAt: cartDoc?.updatedAt ? cartDoc.updatedAt.toISOString() : null,
      },
      groupedByStore: [] as CartStoreGroup[],
      estimatedTotal: 0,
    };
  }

  const productIds = rawItems.map((item) => new Types.ObjectId(item.productId));
  const products = await ProductModel.find({
    _id: { $in: productIds },
    isActive: true,
  }).lean();

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  const storeIds = Array.from(
    new Set(products.map((p) => p.storeId.toString())),
  ).map((id) => new Types.ObjectId(id));
  const categoryIds = Array.from(
    new Set(products.map((p) => p.categoryId.toString())),
  ).map((id) => new Types.ObjectId(id));

  const [stores, categories] = await Promise.all([
    StoreModel.find({ _id: { $in: storeIds }, status: "ACTIVE" })
      .select({ name: 1, slug: 1 })
      .lean(),
    CategoryModel.find({ _id: { $in: categoryIds } })
      .select({ name: 1 })
      .lean(),
  ]);

  const storeMap = new Map(stores.map((s) => [s._id.toString(), s]));
  const categoryMap = new Map(categories.map((c) => [c._id.toString(), c.name]));

  const hydratedItems: HydratedCartItem[] = [];
  const validRawItems = [];
  let pruned = false;

  for (const raw of rawItems) {
    const prodIdStr = raw.productId.toString();
    const product = productMap.get(prodIdStr);
    if (!product || product.stock <= 0) {
      pruned = true;
      continue;
    }

    const store = storeMap.get(product.storeId.toString());
    if (!store) {
      pruned = true;
      continue;
    }

    const clampedQty = Math.min(raw.quantity, product.stock);
    if (clampedQty !== raw.quantity) {
      pruned = true;
    }

    const basePrice = roundCurrency(product.price);
    const discountPercent = Math.min(90, Math.max(0, product.discountPercent ?? 0));
    const effectivePrice = roundCurrency(
      discountPercent > 0 ? basePrice * (1 - discountPercent / 100) : basePrice,
    );
    const lineTotal = roundCurrency(effectivePrice * clampedQty);

    validRawItems.push({
      productId: product._id,
      storeId: product.storeId,
      quantity: clampedQty,
      unitPriceSnapshot: effectivePrice,
    });

    hydratedItems.push({
      productId: prodIdStr,
      name: product.name,
      imageUrl: product.imageUrl,
      categoryName: categoryMap.get(product.categoryId.toString()) ?? "Uncategorized",
      unit: product.unit,
      price: basePrice,
      discountPercent,
      effectivePrice,
      stock: Math.max(0, Math.floor(product.stock)),
      storeId: store._id.toString(),
      storeName: store.name,
      quantity: clampedQty,
      lineTotal,
      unitPriceSnapshot: effectivePrice,
    });
  }

  if (pruned) {
    await CartModel.updateOne(
      { customerId },
      { $set: { items: validRawItems } },
    );
  }

  const groupMap = new Map<string, CartStoreGroup>();
  let totalItems = 0;
  let estimatedTotal = 0;

  for (const item of hydratedItems) {
    totalItems += item.quantity;
    estimatedTotal = roundCurrency(estimatedTotal + item.lineTotal);

    const existingGroup = groupMap.get(item.storeId) ?? {
      storeId: item.storeId,
      storeName: item.storeName,
      items: [],
      subtotal: 0,
    };
    existingGroup.items.push(item);
    existingGroup.subtotal = roundCurrency(existingGroup.subtotal + item.lineTotal);
    groupMap.set(item.storeId, existingGroup);
  }

  return {
    cart: {
      customerId: customerId.toString(),
      items: hydratedItems,
      totalItems,
      updatedAt: cartDoc?.updatedAt ? cartDoc.updatedAt.toISOString() : new Date().toISOString(),
    },
    groupedByStore: Array.from(groupMap.values()),
    estimatedTotal,
  };
}

export async function getCustomerCart(user: AuthenticatedUser) {
  const customerId = new Types.ObjectId(user.id);
  return buildCartResponse(customerId);
}

export async function addCartItem(
  user: AuthenticatedUser,
  input: AddCartItemInput,
) {
  const customerId = new Types.ObjectId(user.id);
  const productId = new Types.ObjectId(input.productId);

  const product = await ProductModel.findOne({
    _id: productId,
    isActive: true,
  }).lean();

  if (!product) {
    throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found or unavailable.");
  }

  const store = await StoreModel.findOne({
    _id: product.storeId,
    status: "ACTIVE",
  })
    .select({ _id: 1 })
    .lean();

  if (!store) {
    throw new AppError(400, "STORE_UNAVAILABLE", "This product's store is currently unavailable.");
  }

  if (product.stock <= 0) {
    throw new AppError(409, "OUT_OF_STOCK", `${product.name} is currently out of stock.`);
  }

  const existingCart = await CartModel.findOne({ customerId }).lean();
  const existingItems = existingCart?.items ?? [];
  const existingIdx = existingItems.findIndex(
    (item) => item.productId.toString() === productId.toString(),
  );

  const currentQty = existingIdx >= 0 ? existingItems[existingIdx].quantity : 0;
  const nextQty = currentQty + input.quantity;

  if (nextQty > 99) {
    throw new AppError(400, "QUANTITY_LIMIT_EXCEEDED", "Maximum quantity per product is 99.");
  }

  if (nextQty > product.stock) {
    throw new AppError(
      409,
      "INSUFFICIENT_STOCK",
      `Only ${product.stock} available in stock for ${product.name}.`,
    );
  }

  const basePrice = roundCurrency(product.price);
  const discountPercent = Math.min(90, Math.max(0, product.discountPercent ?? 0));
  const effectivePrice = roundCurrency(
    discountPercent > 0 ? basePrice * (1 - discountPercent / 100) : basePrice,
  );

  if (existingIdx >= 0) {
    await CartModel.updateOne(
      { customerId, "items.productId": productId },
      {
        $set: {
          "items.$.quantity": nextQty,
          "items.$.storeId": product.storeId,
          "items.$.unitPriceSnapshot": effectivePrice,
        },
      },
    );
  } else {
    await CartModel.updateOne(
      { customerId },
      {
        $push: {
          items: {
            productId,
            storeId: product.storeId,
            quantity: nextQty,
            unitPriceSnapshot: effectivePrice,
          },
        },
      },
      { upsert: true },
    );
  }

  return buildCartResponse(customerId);
}

export async function updateCartItemQuantity(
  user: AuthenticatedUser,
  productIdStr: string,
  input: UpdateCartItemInput,
) {
  const customerId = new Types.ObjectId(user.id);
  const productId = new Types.ObjectId(productIdStr);

  const cart = await CartModel.findOne({ customerId }).lean();
  const exists = cart?.items.some(
    (item) => item.productId.toString() === productId.toString(),
  );

  if (!exists) {
    throw new AppError(404, "CART_ITEM_NOT_FOUND", "Item not found in cart.");
  }

  const product = await ProductModel.findOne({
    _id: productId,
    isActive: true,
  }).lean();

  if (!product) {
    throw new AppError(404, "PRODUCT_NOT_FOUND", "Product not found or unavailable.");
  }

  if (input.quantity > product.stock) {
    throw new AppError(
      409,
      "INSUFFICIENT_STOCK",
      `Only ${product.stock} available in stock for ${product.name}.`,
    );
  }

  const basePrice = roundCurrency(product.price);
  const discountPercent = Math.min(90, Math.max(0, product.discountPercent ?? 0));
  const effectivePrice = roundCurrency(
    discountPercent > 0 ? basePrice * (1 - discountPercent / 100) : basePrice,
  );

  await CartModel.updateOne(
    { customerId, "items.productId": productId },
    {
      $set: {
        "items.$.quantity": input.quantity,
        "items.$.storeId": product.storeId,
        "items.$.unitPriceSnapshot": effectivePrice,
      },
    },
  );

  return buildCartResponse(customerId);
}

export async function removeCartItem(
  user: AuthenticatedUser,
  productIdStr: string,
) {
  const customerId = new Types.ObjectId(user.id);
  const productId = new Types.ObjectId(productIdStr);

  await CartModel.updateOne(
    { customerId },
    { $pull: { items: { productId } } },
  );

  return buildCartResponse(customerId);
}

export async function clearCustomerCart(user: AuthenticatedUser) {
  const customerId = new Types.ObjectId(user.id);
  await CartModel.updateOne({ customerId }, { $set: { items: [] } });
  return { message: "Cart cleared" };
}
