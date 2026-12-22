import mongoose, { Types, type PipelineStage } from "mongoose";
import { OrderModel } from "../../models/order.model.js";
import { findAuthUsersByIds } from "../../utils/auth-users.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { escapeRegex } from "../../utils/slug.js";
import type { AdminTransactionListQuery } from "./transaction.validation.js";

function roundCurrency(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

export interface AdminTransactionItem {
  id: string;
  transactionId: string;
  checkoutGroupId: string;
  orderNumber: string;
  orderNumbers: string[];
  isMultiStore: boolean;
  customer: {
    id: string;
    name: string | null;
    email: string | null;
  };
  amount: number;
  currency: string;
  method: string | null;
  paymentStatus: string;
  source: "payment" | "order";
  createdAt: string;
}

interface RawPaymentDoc {
  _id: Types.ObjectId;
  transactionId?: string;
  checkoutGroupId?: Types.ObjectId;
  customerId?: Types.ObjectId;
  amount?: number;
  currency?: string;
  method?: string;
  status?: string;
  paidAt?: Date | null;
  createdAt?: Date;
  orders?: Array<{ orderNumber?: string }>;
}

interface GroupedOrderTransactionRow {
  _id: Types.ObjectId;
  customerId: Types.ObjectId;
  orderNumbers: string[];
  statuses: string[];
  amount: number;
  createdAt: Date;
}

function resolveGroupPaymentStatus(statuses: string[]): string {
  const unique = new Set(statuses);
  if (unique.size === 1) return statuses[0] ?? "PENDING";
  if (unique.has("PAID")) return "PAID";
  if (unique.has("REFUND_PENDING")) return "REFUND_PENDING";
  if (unique.has("REFUNDED")) return "REFUNDED";
  if (unique.has("PENDING")) return "PENDING";
  if (unique.has("FAILED")) return "FAILED";
  if (unique.has("CANCELLED")) return "CANCELLED";
  if (unique.has("UNPAID")) return "UNPAID";
  return statuses[0] ?? "PENDING";
}

async function listFromPaymentsCollection(
  query: AdminTransactionListQuery,
): Promise<{ items: AdminTransactionItem[]; totalItems: number } | null> {
  const db = mongoose.connection.getClient().db("greenora");
  const paymentsCollection = db.collection("payments");
  const hasPayments = await paymentsCollection.countDocuments({}, { limit: 1 });

  if (hasPayments === 0) {
    return null;
  }

  const match: Record<string, unknown> = {};
  if (query.status) {
    match.status = query.status;
  }
  if (query.method) {
    match.method = query.method;
  }

  const pipeline: Record<string, unknown>[] = [
    { $match: match },
    {
      $lookup: {
        from: "orders",
        localField: "checkoutGroupId",
        foreignField: "checkoutGroupId",
        pipeline: [{ $project: { _id: 0, orderNumber: 1 } }],
        as: "orders",
      },
    },
  ];

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    pipeline.push({
      $match: {
        $or: [
          { transactionId: pattern },
          { "orders.orderNumber": pattern },
        ],
      },
    });
  }

  const skip = (query.page - 1) * query.limit;

  const [facet] = await paymentsCollection
    .aggregate<{
      items: RawPaymentDoc[];
      total: Array<{ count: number }>;
    }>([
      ...pipeline,
      { $sort: { createdAt: -1, _id: -1 } },
      {
        $facet: {
          items: [{ $skip: skip }, { $limit: query.limit }],
          total: [{ $count: "count" }],
        },
      },
    ])
    .toArray();

  const docs = facet?.items ?? [];
  const totalItems = facet?.total[0]?.count ?? 0;

  const customerIds = docs
    .map((doc) => doc.customerId?.toString())
    .filter((id): id is string => Boolean(id));
  const usersMap = await findAuthUsersByIds(customerIds);

  const items: AdminTransactionItem[] = docs.map((doc) => {
    const customerId = doc.customerId?.toString() ?? "";
    const user = usersMap.get(customerId);
    const orderNumbers = (doc.orders ?? [])
      .map((order) => order.orderNumber)
      .filter((num): num is string => typeof num === "string" && num.length > 0);
    const checkoutGroupId = doc.checkoutGroupId?.toString() ?? "";

    return {
      id: doc._id.toString(),
      transactionId:
        typeof doc.transactionId === "string" && doc.transactionId.trim()
          ? doc.transactionId
          : `PAY-${doc._id.toString().slice(-8).toUpperCase()}`,
      checkoutGroupId,
      orderNumber: orderNumbers[0] ?? "—",
      orderNumbers,
      isMultiStore: orderNumbers.length > 1,
      customer: {
        id: customerId,
        name: user?.name ?? null,
        email: user?.email ?? null,
      },
      amount: roundCurrency(Number(doc.amount ?? 0)),
      currency:
        typeof doc.currency === "string" && doc.currency.trim()
          ? doc.currency
          : "BDT",
      method: typeof doc.method === "string" ? doc.method : null,
      paymentStatus: typeof doc.status === "string" ? doc.status : "PENDING",
      source: "payment",
      createdAt: (doc.createdAt ?? new Date()).toISOString(),
    };
  });

  return { items, totalItems };
}

/**
 * Fallback when the dedicated payments collection has no records yet.
 * Groups child orders by checkoutGroupId so each multi-store checkout produces
 * a single transaction row with the combined total (never duplicated per store).
 */
async function listFromGroupedOrders(
  query: AdminTransactionListQuery,
): Promise<{ items: AdminTransactionItem[]; totalItems: number }> {
  const preMatch: Record<string, unknown> = {};
  if (query.status) {
    // EXPIRED only exists on payments, never on orders.
    if (query.status === "EXPIRED") {
      return { items: [], totalItems: 0 };
    }
    preMatch.paymentStatus = query.status;
  }
  if (query.method) {
    // Orders collection does not store payment method.
    return { items: [], totalItems: 0 };
  }

  const pipeline: PipelineStage[] = [];
  if (Object.keys(preMatch).length > 0) {
    pipeline.push({ $match: preMatch });
  }

  pipeline.push({
    $group: {
      _id: "$checkoutGroupId",
      customerId: { $first: "$customerId" },
      orderNumbers: { $push: "$orderNumber" },
      statuses: { $push: "$paymentStatus" },
      amount: { $sum: "$total" },
      createdAt: { $min: "$createdAt" },
    },
  });

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    pipeline.push({
      $match: {
        orderNumbers: pattern,
      },
    });
  }

  const skip = (query.page - 1) * query.limit;

  const [facet] = await OrderModel.aggregate<{
    items: GroupedOrderTransactionRow[];
    total: Array<{ count: number }>;
  }>([
    ...pipeline,
    { $sort: { createdAt: -1, _id: -1 } },
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: query.limit }],
        total: [{ $count: "count" }],
      },
    },
  ]);

  const rows = facet?.items ?? [];
  const totalItems = facet?.total[0]?.count ?? 0;

  const customerIds = rows
    .map((row) => row.customerId?.toString())
    .filter((id): id is string => Boolean(id));
  const usersMap = await findAuthUsersByIds(customerIds);

  const items: AdminTransactionItem[] = rows.map((row) => {
    const customerId = row.customerId?.toString() ?? "";
    const user = usersMap.get(customerId);
    const checkoutGroupId = row._id.toString();
    const orderNumbers = [...row.orderNumbers].sort();
    const primaryOrder = orderNumbers[0] ?? "—";
    const transactionId =
      orderNumbers.length > 1
        ? `GRP-${checkoutGroupId.slice(-8).toUpperCase()}`
        : primaryOrder;

    return {
      id: checkoutGroupId,
      transactionId,
      checkoutGroupId,
      orderNumber: primaryOrder,
      orderNumbers,
      isMultiStore: orderNumbers.length > 1,
      customer: {
        id: customerId,
        name: user?.name ?? null,
        email: user?.email ?? null,
      },
      amount: roundCurrency(row.amount),
      currency: "BDT",
      method: null,
      paymentStatus: resolveGroupPaymentStatus(row.statuses),
      source: "order",
      createdAt: (row.createdAt ?? new Date()).toISOString(),
    };
  });

  return { items, totalItems };
}

export async function listAdminTransactions(query: AdminTransactionListQuery) {
  const result =
    (await listFromPaymentsCollection(query)) ??
    (await listFromGroupedOrders(query));

  return {
    items: result.items,
    meta: buildPaginationMeta(result.totalItems, query.page, query.limit),
  };
}
