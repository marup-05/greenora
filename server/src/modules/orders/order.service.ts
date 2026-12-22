import { Types, type QueryFilter } from "mongoose";
import type { AuthenticatedUser } from "../../middlewares/auth.middleware.js";
import {
  OrderModel,
  ORDER_PAYMENT_STATUSES,
  ORDER_STATUSES,
  type Order,
  type OrderStatus,
} from "../../models/order.model.js";
import { ProductModel } from "../../models/product.model.js";
import { StoreModel } from "../../models/store.model.js";
import { AppError } from "../../utils/app-error.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { escapeRegex } from "../../utils/slug.js";
import { getAssignedStoreForManager } from "../stores/store.service.js";
import type {
  CancelCustomerOrderInput,
  CustomerOrderListQuery,
  ManagerOrderListQuery,
  UpdateManagerOrderStatusInput,
} from "./order.validation.js";

/**
 * Allowed forward transitions for store managers.
 * Matches the documented order state machine:
 * PENDING -> CONFIRMED -> PROCESSING -> READY_FOR_DELIVERY ->
 * OUT_FOR_DELIVERY -> DELIVERED, plus PENDING -> CANCELLED.
 */
const MANAGER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING"],
  PROCESSING: ["READY_FOR_DELIVERY"],
  READY_FOR_DELIVERY: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

function serializeOrder(doc: Record<string, unknown>) {
  return doc;
}

async function resolveManagerStoreId(user: AuthenticatedUser): Promise<string> {
  const store = await getAssignedStoreForManager(user.id, user.storeId, false);
  return store._id.toString();
}

export async function listManagerOrders(
  user: AuthenticatedUser,
  query: ManagerOrderListQuery,
) {
  const storeId = await resolveManagerStoreId(user);

  const filter: QueryFilter<Order> = {
    storeId: new Types.ObjectId(storeId),
  };

  if (query.orderStatus) {
    filter.orderStatus = query.orderStatus;
  }

  if (query.paymentStatus) {
    filter.paymentStatus = query.paymentStatus;
  }

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { orderNumber: pattern },
      { "deliveryInfo.name": pattern },
      { "deliveryInfo.phone": pattern },
    ];
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, totalItems] = await Promise.all([
    OrderModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit)
      .select("-__v")
      .lean(),
    OrderModel.countDocuments(filter),
  ]);

  return {
    items: docs.map((doc) => serializeOrder(doc as Record<string, unknown>)),
    meta: buildPaginationMeta(totalItems, query.page, query.limit),
  };
}

export async function getManagerOrderById(
  user: AuthenticatedUser,
  orderId: string,
) {
  const storeId = await resolveManagerStoreId(user);
  const order = await OrderModel.findOne({
    _id: orderId,
    storeId: new Types.ObjectId(storeId),
  })
    .select("-__v")
    .lean();

  if (!order) {
    throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
  }

  return serializeOrder(order as Record<string, unknown>);
}

async function restoreOrderStock(
  storeObjectId: Types.ObjectId,
  order: {
    items: Array<{ productId: Types.ObjectId; quantity: number }>;
  },
): Promise<void> {
  if (order.items.length === 0) {
    return;
  }

  const operations = order.items
    .filter(
      (item) =>
        item.productId &&
        Types.ObjectId.isValid(String(item.productId)) &&
        item.quantity > 0,
    )
    .map((item) => ({
      updateOne: {
        filter: { _id: item.productId, storeId: storeObjectId },
        update: { $inc: { stock: item.quantity } },
      },
    }));

  if (operations.length > 0) {
    await ProductModel.bulkWrite(operations);
  }
}

export async function updateManagerOrderStatus(
  user: AuthenticatedUser,
  orderId: string,
  input: UpdateManagerOrderStatusInput,
) {
  const storeId = await resolveManagerStoreId(user);
  const storeObjectId = new Types.ObjectId(storeId);

  const existing = await OrderModel.findOne({
    _id: orderId,
    storeId: storeObjectId,
  });

  if (!existing) {
    throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
  }

  const currentStatus = existing.orderStatus as OrderStatus;
  const nextStatus = input.orderStatus;

  if (!MANAGER_TRANSITIONS[currentStatus].includes(nextStatus)) {
    throw new AppError(
      400,
      "INVALID_ORDER_TRANSITION",
      `Order cannot transition from ${currentStatus} to ${nextStatus}`,
    );
  }

  const setFields: Record<string, unknown> = {
    orderStatus: nextStatus,
  };

  const previousPaymentStatus = existing.paymentStatus;
  const previousOrderStatus = currentStatus;

  if (nextStatus === "CANCELLED") {
    setFields.cancelledAt = new Date();
    setFields.cancelReason = input.reason ?? "Cancelled by store manager";

    if (previousPaymentStatus === "PAID") {
      setFields.paymentStatus = "REFUND_PENDING";
    } else if (
      previousPaymentStatus === "UNPAID" ||
      previousPaymentStatus === "PENDING"
    ) {
      setFields.paymentStatus = "CANCELLED";
    }
  }

  // Guarded update ensures concurrent requests cannot apply the same
  // transition (and stock restoration) more than once.
  const updated = await OrderModel.findOneAndUpdate(
    {
      _id: orderId,
      storeId: storeObjectId,
      orderStatus: currentStatus,
    },
    { $set: setFields },
    { new: true, runValidators: true },
  )
    .select("-__v")
    .lean();

  if (!updated) {
    throw new AppError(
      409,
      "ORDER_STATUS_CONFLICT",
      "Order status changed concurrently. Please refresh and try again.",
    );
  }

  if (nextStatus === "CANCELLED") {
    try {
      await restoreOrderStock(
        storeObjectId,
        existing as unknown as {
          items: Array<{ productId: Types.ObjectId; quantity: number }>;
        },
      );
    } catch (error) {
      // Compensate the status transition if stock restoration fails.
      await OrderModel.updateOne(
        {
          _id: orderId,
          storeId: storeObjectId,
          orderStatus: "CANCELLED",
        },
        {
          $set: {
            orderStatus: previousOrderStatus,
            paymentStatus: previousPaymentStatus,
            cancelledAt: null,
            cancelReason: null,
          },
        },
      );
      throw error;
    }
  }

  return serializeOrder(updated as Record<string, unknown>);
}

export function getManagerOrderMeta() {
  return {
    orderStatuses: ORDER_STATUSES,
    paymentStatuses: ORDER_PAYMENT_STATUSES,
  };
}

export async function listCustomerOrders(
  user: AuthenticatedUser,
  query: CustomerOrderListQuery,
) {
  const customerId = new Types.ObjectId(user.id);
  const filter: QueryFilter<Order> = { customerId };

  if (query.orderStatus) {
    filter.orderStatus = query.orderStatus;
  }

  const skip = (query.page - 1) * query.limit;

  const [orders, totalItems] = await Promise.all([
    OrderModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit)
      .select("-__v")
      .lean(),
    OrderModel.countDocuments(filter),
  ]);

  const storeIds = Array.from(
    new Set(orders.map((order) => order.storeId.toString())),
  ).map((id) => new Types.ObjectId(id));

  const storeMap = new Map<string, { id: string; name: string; slug: string }>();
  if (storeIds.length > 0) {
    const stores = await StoreModel.find({ _id: { $in: storeIds } })
      .select({ name: 1, slug: 1 })
      .lean();
    for (const store of stores) {
      const id = store._id.toString();
      storeMap.set(id, { id, name: store.name, slug: store.slug });
    }
  }

  const items = orders.map((order) => {
    const storeIdStr = order.storeId.toString();
    return {
      ...order,
      id: order._id.toString(),
      store: storeMap.get(storeIdStr) ?? {
        id: storeIdStr,
        name: "Store",
        slug: "",
      },
    };
  });

  return {
    items,
    meta: buildPaginationMeta(totalItems, query.page, query.limit),
  };
}

export async function getCustomerOrderById(
  user: AuthenticatedUser,
  orderId: string,
) {
  const customerId = new Types.ObjectId(user.id);
  const order = await OrderModel.findOne({
    _id: new Types.ObjectId(orderId),
    customerId,
  })
    .select("-__v")
    .lean();

  if (!order) {
    throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
  }

  const store = await StoreModel.findById(order.storeId)
    .select({ name: 1, slug: 1 })
    .lean();

  return {
    ...order,
    id: order._id.toString(),
    store: store
      ? { id: store._id.toString(), name: store.name, slug: store.slug }
      : { id: order.storeId.toString(), name: "Store", slug: "" },
  };
}

export async function cancelCustomerOrder(
  user: AuthenticatedUser,
  orderId: string,
  input: CancelCustomerOrderInput,
) {
  const customerId = new Types.ObjectId(user.id);
  const orderObjectId = new Types.ObjectId(orderId);

  const existing = await OrderModel.findOne({
    _id: orderObjectId,
    customerId,
  }).lean();

  if (!existing) {
    throw new AppError(404, "ORDER_NOT_FOUND", "Order not found");
  }

  if (existing.orderStatus !== "PENDING") {
    throw new AppError(
      400,
      "ORDER_NOT_CANCELLABLE",
      "Only pending orders can be cancelled.",
    );
  }

  const previousPaymentStatus = existing.paymentStatus;
  const setFields: Record<string, unknown> = {
    orderStatus: "CANCELLED",
    cancelledAt: new Date(),
    cancelReason: input.reason?.trim() || "Cancelled by customer",
  };

  if (previousPaymentStatus === "PAID") {
    setFields.paymentStatus = "REFUND_PENDING";
  } else if (
    previousPaymentStatus === "UNPAID" ||
    previousPaymentStatus === "PENDING"
  ) {
    setFields.paymentStatus = "CANCELLED";
  }

  const updated = await OrderModel.findOneAndUpdate(
    {
      _id: orderObjectId,
      customerId,
      orderStatus: "PENDING",
    },
    { $set: setFields },
    { new: true, runValidators: true },
  )
    .select("-__v")
    .lean();

  if (!updated) {
    throw new AppError(
      409,
      "ORDER_STATUS_CONFLICT",
      "Order status changed concurrently. Please refresh and try again.",
    );
  }

  try {
    await restoreOrderStock(
      new Types.ObjectId(existing.storeId.toString()),
      existing as unknown as {
        items: Array<{ productId: Types.ObjectId; quantity: number }>;
      },
    );
  } catch (error) {
    await OrderModel.updateOne(
      { _id: orderObjectId, customerId, orderStatus: "CANCELLED" },
      {
        $set: {
          orderStatus: "PENDING",
          paymentStatus: previousPaymentStatus,
          cancelledAt: null,
          cancelReason: null,
        },
      },
    );
    throw error;
  }

  return {
    ...updated,
    id: updated._id.toString(),
  };
}
