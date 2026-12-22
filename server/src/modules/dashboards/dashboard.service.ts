import mongoose, { Types } from "mongoose";
import type { AuthenticatedUser } from "../../middlewares/auth.middleware.js";
import { OrderModel, ORDER_STATUSES } from "../../models/order.model.js";
import { ProductModel } from "../../models/product.model.js";
import { StoreModel } from "../../models/store.model.js";
import { countAuthUsersByRole } from "../../utils/auth-users.js";
import { getAssignedStoreForManager } from "../stores/store.service.js";
import type {
  AdminDashboardQuery,
  DashboardDays,
  ManagerDashboardQuery,
} from "./dashboard.validation.js";

const ORDER_PAYMENT_STATUSES = [
  "UNPAID",
  "PENDING",
  "PAID",
  "FAILED",
  "CANCELLED",
  "REFUND_PENDING",
  "REFUNDED",
] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

function roundCurrency(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function buildDateBuckets(from: Date, days: DashboardDays): string[] {
  const buckets: string[] = [];
  for (let index = 0; index < days; index += 1) {
    buckets.push(formatUtcDate(new Date(from.getTime() + index * DAY_MS)));
  }
  return buckets;
}

interface ProductSummaryAggregate {
  totalProducts: number;
  activeProducts: number;
  inactiveProducts: number;
  inStockCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalStockUnits: number;
  inventoryValue: number;
}

interface ProductFacetResult {
  summary: ProductSummaryAggregate[];
  lowStockProducts: Array<Record<string, unknown>>;
  outOfStockProducts: Array<Record<string, unknown>>;
}

interface OrderFacetResult {
  totals: Array<{ totalOrders: number; pendingOrders: number }>;
  statusCounts: Array<{ _id: string; count: number }>;
  paymentStatusCounts: Array<{ _id: string; count: number; amount: number }>;
  rangeTotals: Array<{
    ordersInRange: number;
    pendingOrdersInRange: number;
  }>;
  paidRevenue: Array<{
    storeRevenue: number;
    paidOrders: number;
    paidUnits: number;
  }>;
  lifetimeRevenue: Array<{
    lifetimeRevenue: number;
    totalPaidOrders: number;
  }>;
  revenueSeries: Array<{ _id: string; revenue: number; orders: number }>;
  topProducts: Array<Record<string, unknown>>;
  recentOrders: Array<Record<string, unknown>>;
}

/**
 * Store-scoped MongoDB aggregation pipeline for product and inventory KPIs.
 * The pipeline always begins with $match on the assigned store's ObjectId.
 */
async function aggregateStoreProducts(storeId: Types.ObjectId) {
  const [result] = await ProductModel.aggregate<ProductFacetResult>([
    { $match: { storeId } },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              totalProducts: { $sum: 1 },
              activeProducts: { $sum: { $cond: ["$isActive", 1, 0] } },
              inactiveProducts: { $sum: { $cond: ["$isActive", 0, 1] } },
              inStockCount: {
                $sum: { $cond: [{ $gt: ["$stock", 0] }, 1, 0] },
              },
              lowStockCount: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $gt: ["$stock", 0] },
                        { $lte: ["$stock", "$lowStockThreshold"] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              outOfStockCount: {
                $sum: { $cond: [{ $eq: ["$stock", 0] }, 1, 0] },
              },
              totalStockUnits: { $sum: "$stock" },
              inventoryValue: {
                $sum: { $multiply: ["$stock", "$effectivePrice"] },
              },
            },
          },
        ],
        lowStockProducts: [
          {
            $match: {
              stock: { $gt: 0 },
              $expr: { $lte: ["$stock", "$lowStockThreshold"] },
            },
          },
          { $sort: { stock: 1, name: 1 } },
          { $limit: 5 },
          {
            $project: {
              _id: 0,
              productId: "$_id",
              name: 1,
              imageUrl: 1,
              stock: 1,
              lowStockThreshold: 1,
              unit: 1,
              effectivePrice: 1,
              isActive: 1,
            },
          },
        ],
        outOfStockProducts: [
          { $match: { stock: 0 } },
          { $sort: { name: 1 } },
          { $limit: 5 },
          {
            $project: {
              _id: 0,
              productId: "$_id",
              name: 1,
              imageUrl: 1,
              stock: 1,
              lowStockThreshold: 1,
              unit: 1,
              effectivePrice: 1,
              isActive: 1,
            },
          },
        ],
      },
    },
  ]);

  return (
    result ?? {
      summary: [],
      lowStockProducts: [],
      outOfStockProducts: [],
    }
  );
}

/**
 * Store-scoped MongoDB aggregation pipeline for order, payment, revenue and
 * top-product analytics. Revenue branches require paymentStatus "PAID" and
 * exclude cancelled orders, so unpaid, pending, failed, cancelled,
 * refund-pending and refunded amounts are never counted as revenue.
 */
async function aggregateStoreOrders(
  storeId: Types.ObjectId,
  from: Date,
  to: Date,
) {
  const paidOrderMatch = {
    paymentStatus: "PAID",
    orderStatus: { $ne: "CANCELLED" },
  };

  const [result] = await OrderModel.aggregate<OrderFacetResult>([
    { $match: { storeId } },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              pendingOrders: {
                $sum: {
                  $cond: [{ $eq: ["$orderStatus", "PENDING"] }, 1, 0],
                },
              },
            },
          },
        ],
        statusCounts: [
          { $group: { _id: "$orderStatus", count: { $sum: 1 } } },
        ],
        paymentStatusCounts: [
          {
            $group: {
              _id: "$paymentStatus",
              count: { $sum: 1 },
              amount: { $sum: "$total" },
            },
          },
        ],
        rangeTotals: [
          { $match: { createdAt: { $gte: from, $lte: to } } },
          {
            $group: {
              _id: null,
              ordersInRange: { $sum: 1 },
              pendingOrdersInRange: {
                $sum: {
                  $cond: [{ $eq: ["$orderStatus", "PENDING"] }, 1, 0],
                },
              },
            },
          },
        ],
        paidRevenue: [
          {
            $match: {
              ...paidOrderMatch,
              createdAt: { $gte: from, $lte: to },
            },
          },
          {
            $group: {
              _id: null,
              storeRevenue: { $sum: "$total" },
              paidOrders: { $sum: 1 },
              paidUnits: {
                $sum: {
                  $sum: {
                    $map: {
                      input: "$items",
                      as: "item",
                      in: "$$item.quantity",
                    },
                  },
                },
              },
            },
          },
        ],
        lifetimeRevenue: [
          { $match: paidOrderMatch },
          {
            $group: {
              _id: null,
              lifetimeRevenue: { $sum: "$total" },
              totalPaidOrders: { $sum: 1 },
            },
          },
        ],
        revenueSeries: [
          {
            $match: {
              ...paidOrderMatch,
              createdAt: { $gte: from, $lte: to },
            },
          },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$createdAt",
                  timezone: "UTC",
                },
              },
              revenue: { $sum: "$total" },
              orders: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
        topProducts: [
          {
            $match: {
              ...paidOrderMatch,
              createdAt: { $gte: from, $lte: to },
            },
          },
          { $unwind: "$items" },
          {
            $group: {
              _id: "$items.productId",
              name: { $first: "$items.productNameSnapshot" },
              imageUrl: { $first: "$items.imageUrlSnapshot" },
              unit: { $first: "$items.unitSnapshot" },
              quantitySold: { $sum: "$items.quantity" },
              revenue: { $sum: "$items.lineTotal" },
              orderIds: { $addToSet: "$_id" },
            },
          },
          {
            $project: {
              _id: 0,
              productId: "$_id",
              name: 1,
              imageUrl: 1,
              unit: 1,
              quantitySold: 1,
              revenue: 1,
              orderCount: { $size: "$orderIds" },
            },
          },
          { $sort: { quantitySold: -1, revenue: -1 } },
          { $limit: 5 },
        ],
        recentOrders: [
          { $sort: { createdAt: -1, _id: -1 } },
          { $limit: 6 },
          {
            $project: {
              _id: 0,
              orderId: "$_id",
              orderNumber: 1,
              customerId: 1,
              items: 1,
              subtotal: 1,
              discountTotal: 1,
              total: 1,
              orderStatus: 1,
              paymentStatus: 1,
              deliveryInfo: 1,
              createdAt: 1,
              updatedAt: 1,
            },
          },
        ],
      },
    },
  ]);

  return (
    result ?? {
      totals: [],
      statusCounts: [],
      paymentStatusCounts: [],
      rangeTotals: [],
      paidRevenue: [],
      lifetimeRevenue: [],
      revenueSeries: [],
      topProducts: [],
      recentOrders: [],
    }
  );
}

export async function getManagerDashboard(
  user: AuthenticatedUser,
  query: ManagerDashboardQuery,
) {
  const store = await getAssignedStoreForManager(user.id, user.storeId, false);
  const storeId = store._id;
  const storeObjectId = new Types.ObjectId(storeId.toString());

  const days = query.days;
  const to = new Date();
  const from = new Date(to.getTime() - (days - 1) * DAY_MS);
  from.setUTCHours(0, 0, 0, 0);

  const [productResult, orderResult] = await Promise.all([
    aggregateStoreProducts(storeObjectId),
    aggregateStoreOrders(storeObjectId, from, to),
  ]);

  const productSummary: ProductSummaryAggregate = productResult.summary[0] ?? {
    totalProducts: 0,
    activeProducts: 0,
    inactiveProducts: 0,
    inStockCount: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    totalStockUnits: 0,
    inventoryValue: 0,
  };

  const orderTotals = orderResult.totals[0] ?? {
    totalOrders: 0,
    pendingOrders: 0,
  };
  const rangeTotals = orderResult.rangeTotals[0] ?? {
    ordersInRange: 0,
    pendingOrdersInRange: 0,
  };
  const paidRevenue = orderResult.paidRevenue[0] ?? {
    storeRevenue: 0,
    paidOrders: 0,
    paidUnits: 0,
  };
  const lifetimeRevenue = orderResult.lifetimeRevenue[0] ?? {
    lifetimeRevenue: 0,
    totalPaidOrders: 0,
  };

  const ordersByStatus: Record<string, number> = {};
  for (const status of ORDER_STATUSES) {
    ordersByStatus[status] = 0;
  }
  for (const row of orderResult.statusCounts) {
    if (row._id) {
      ordersByStatus[row._id] = row.count;
    }
  }

  const paymentsByStatus: Record<string, { count: number; amount: number }> =
    {};
  for (const status of ORDER_PAYMENT_STATUSES) {
    paymentsByStatus[status] = { count: 0, amount: 0 };
  }
  for (const row of orderResult.paymentStatusCounts) {
    if (row._id) {
      paymentsByStatus[row._id] = {
        count: row.count,
        amount: roundCurrency(row.amount),
      };
    }
  }

  const seriesMap = new Map(
    orderResult.revenueSeries.map((entry) => [
      entry._id,
      { revenue: roundCurrency(entry.revenue), orders: entry.orders },
    ]),
  );
  const revenueSeries = buildDateBuckets(from, days).map((date) => {
    const entry = seriesMap.get(date);
    return {
      date,
      revenue: entry?.revenue ?? 0,
      orders: entry?.orders ?? 0,
    };
  });

  const topProducts = orderResult.topProducts.map((item) => ({
    ...item,
    revenue: roundCurrency(Number(item.revenue ?? 0)),
  }));

  const lowStockProducts = productResult.lowStockProducts;
  const outOfStockProducts = productResult.outOfStockProducts;

  return {
    range: {
      days,
      from: from.toISOString(),
      to: to.toISOString(),
    },
    store: {
      id: store._id.toString(),
      name: store.name,
      slug: store.slug,
      status: store.status,
    },
    kpis: {
      totalProducts: productSummary.totalProducts,
      activeProducts: productSummary.activeProducts,
      inactiveProducts: productSummary.inactiveProducts,
      inStockCount: productSummary.inStockCount,
      lowStockCount: productSummary.lowStockCount,
      outOfStockCount: productSummary.outOfStockCount,
      totalStockUnits: productSummary.totalStockUnits,
      inventoryValue: roundCurrency(productSummary.inventoryValue),
      totalOrders: orderTotals.totalOrders,
      pendingOrders: orderTotals.pendingOrders,
      ordersByStatus,
      paymentsByStatus,
      ordersInRange: rangeTotals.ordersInRange,
      pendingOrdersInRange: rangeTotals.pendingOrdersInRange,
      storeRevenue: roundCurrency(paidRevenue.storeRevenue),
      paidOrders: paidRevenue.paidOrders,
      paidUnits: paidRevenue.paidUnits,
      lifetimeRevenue: roundCurrency(lifetimeRevenue.lifetimeRevenue),
      totalPaidOrders: lifetimeRevenue.totalPaidOrders,
    },
    revenueSeries,
    topProducts,
    recentOrders: orderResult.recentOrders,
    lowStockProducts,
    outOfStockProducts,
  };
}

interface AdminOrderFacetResult {
  totals: Array<{
    totalOrders: number;
    pendingOrders: number;
    deliveredOrders: number;
  }>;
  statusCounts: Array<{ _id: string; count: number }>;
  paidGroupRevenue: Array<{
    totalRevenue: number;
    paidGroups: number;
  }>;
  paidGroupSeries: Array<{
    _id: string;
    revenue: number;
    orders: number;
  }>;
}

interface PaymentRevenueFacetResult {
  totals: Array<{
    totalRevenue: number;
    paidCount: number;
  }>;
  series: Array<{
    _id: string;
    revenue: number;
    orders: number;
  }>;
}

async function aggregateAdminOrders(from: Date, to: Date) {
  const [result] = await OrderModel.aggregate<AdminOrderFacetResult>([
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              pendingOrders: {
                $sum: {
                  $cond: [{ $eq: ["$orderStatus", "PENDING"] }, 1, 0],
                },
              },
              deliveredOrders: {
                $sum: {
                  $cond: [{ $eq: ["$orderStatus", "DELIVERED"] }, 1, 0],
                },
              },
            },
          },
        ],
        statusCounts: [
          { $group: { _id: "$orderStatus", count: { $sum: 1 } } },
        ],
        // Group by checkoutGroupId so multi-store orders are counted once per checkout group
        // with the sum of each store's subtotal (no duplicate shared payment total).
        paidGroupRevenue: [
          {
            $match: {
              paymentStatus: "PAID",
              orderStatus: { $ne: "CANCELLED" },
            },
          },
          {
            $group: {
              _id: "$checkoutGroupId",
              groupTotal: { $sum: "$total" },
            },
          },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: "$groupTotal" },
              paidGroups: { $sum: 1 },
            },
          },
        ],
        paidGroupSeries: [
          {
            $match: {
              paymentStatus: "PAID",
              orderStatus: { $ne: "CANCELLED" },
              createdAt: { $gte: from, $lte: to },
            },
          },
          {
            $group: {
              _id: "$checkoutGroupId",
              groupTotal: { $sum: "$total" },
              groupDate: { $min: "$createdAt" },
            },
          },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$groupDate",
                  timezone: "UTC",
                },
              },
              revenue: { $sum: "$groupTotal" },
              orders: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]);

  return (
    result ?? {
      totals: [],
      statusCounts: [],
      paidGroupRevenue: [],
      paidGroupSeries: [],
    }
  );
}

async function aggregatePaymentsRevenue(from: Date, to: Date) {
  const db = mongoose.connection.getClient().db("greenora");
  const paymentsCollection = db.collection("payments");
  const hasPayments = await paymentsCollection.countDocuments({}, { limit: 1 });

  if (hasPayments === 0) {
    return null;
  }

  const [result] = await paymentsCollection
    .aggregate<PaymentRevenueFacetResult>([
      { $match: { status: "PAID" } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalRevenue: { $sum: "$amount" },
                paidCount: { $sum: 1 },
              },
            },
          ],
          series: [
            {
              $addFields: {
                effectiveDate: { $ifNull: ["$paidAt", "$createdAt"] },
              },
            },
            { $match: { effectiveDate: { $gte: from, $lte: to } } },
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: "%Y-%m-%d",
                    date: "$effectiveDate",
                    timezone: "UTC",
                  },
                },
                revenue: { $sum: "$amount" },
                orders: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
        },
      },
    ])
    .toArray();

  return (
    result ?? {
      totals: [],
      series: [],
    }
  );
}

export async function getAdminDashboard(query: AdminDashboardQuery) {
  const days = query.days;
  const to = new Date();
  const from = new Date(to.getTime() - (days - 1) * DAY_MS);
  from.setUTCHours(0, 0, 0, 0);

  const [userCounts, totalStores, totalProducts, orderResult, paymentResult] =
    await Promise.all([
      countAuthUsersByRole(),
      StoreModel.countDocuments({}),
      ProductModel.countDocuments({}),
      aggregateAdminOrders(from, to),
      aggregatePaymentsRevenue(from, to),
    ]);

  const orderTotals = orderResult.totals[0] ?? {
    totalOrders: 0,
    pendingOrders: 0,
    deliveredOrders: 0,
  };

  const ordersByStatus: Record<string, number> = {};
  for (const status of ORDER_STATUSES) {
    ordersByStatus[status] = 0;
  }
  for (const row of orderResult.statusCounts) {
    if (row._id) {
      ordersByStatus[row._id] = row.count;
    }
  }

  // Prefer the dedicated payments collection (1 record per checkout group)
  // so multi-store order totals are never double-counted; fall back to
  // checkoutGroupId-grouped paid orders when payments has not been populated yet.
  const revenueSource = paymentResult ? "payments" : "orders";
  const verifiedRevenue = paymentResult
    ? roundCurrency(paymentResult.totals[0]?.totalRevenue ?? 0)
    : roundCurrency(orderResult.paidGroupRevenue[0]?.totalRevenue ?? 0);

  const rawSeries = paymentResult
    ? paymentResult.series
    : orderResult.paidGroupSeries;

  const seriesMap = new Map(
    rawSeries.map((entry) => [
      entry._id,
      { revenue: roundCurrency(entry.revenue), orders: entry.orders },
    ]),
  );

  const revenueSeries = buildDateBuckets(from, days).map((date) => {
    const entry = seriesMap.get(date);
    return {
      date,
      revenue: entry?.revenue ?? 0,
      orders: entry?.orders ?? 0,
    };
  });

  const revenueInRange = roundCurrency(
    revenueSeries.reduce((sum, point) => sum + point.revenue, 0),
  );

  return {
    range: {
      days,
      from: from.toISOString(),
      to: to.toISOString(),
    },
    kpis: {
      totalCustomers: userCounts.customers,
      totalManagers: userCounts.managers,
      totalAdmins: userCounts.admins,
      totalUsers: userCounts.totalUsers,
      totalStores,
      totalProducts,
      totalOrders: orderTotals.totalOrders,
      pendingOrders: orderTotals.pendingOrders,
      deliveredOrders: orderTotals.deliveredOrders,
      verifiedRevenue,
      revenueInRange,
    },
    revenueSource,
    ordersByStatus,
    revenueSeries,
  };
}

interface CustomerOrderSummaryFacet {
  totals: Array<{
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
  }>;
  recentOrders: Array<{
    _id: Types.ObjectId;
    orderNumber: string;
    storeId: Types.ObjectId;
    total: number;
    orderStatus: string;
    paymentStatus: string;
    createdAt: Date;
    items: Array<unknown>;
  }>;
}

export async function getCustomerDashboard(user: AuthenticatedUser) {
  const customerId = new Types.ObjectId(user.id);

  const [facet] = await OrderModel.aggregate<CustomerOrderSummaryFacet>([
    { $match: { customerId } },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              pendingOrders: {
                $sum: {
                  $cond: [{ $eq: ["$orderStatus", "PENDING"] }, 1, 0],
                },
              },
              completedOrders: {
                $sum: {
                  $cond: [{ $eq: ["$orderStatus", "DELIVERED"] }, 1, 0],
                },
              },
              cancelledOrders: {
                $sum: {
                  $cond: [{ $eq: ["$orderStatus", "CANCELLED"] }, 1, 0],
                },
              },
            },
          },
        ],
        recentOrders: [
          { $sort: { createdAt: -1, _id: -1 } },
          { $limit: 5 },
          {
            $project: {
              orderNumber: 1,
              storeId: 1,
              total: 1,
              orderStatus: 1,
              paymentStatus: 1,
              createdAt: 1,
              items: 1,
            },
          },
        ],
      },
    },
  ]);

  const totals = facet?.totals[0] ?? {
    totalOrders: 0,
    pendingOrders: 0,
    completedOrders: 0,
    cancelledOrders: 0,
  };

  const recentDocs = facet?.recentOrders ?? [];
  const storeIds = Array.from(
    new Set(recentDocs.map((order) => order.storeId.toString())),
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

  const recentOrders = recentDocs.map((order) => {
    const storeIdStr = order.storeId.toString();
    return {
      id: order._id.toString(),
      orderNumber: order.orderNumber,
      store: storeMap.get(storeIdStr) ?? {
        id: storeIdStr,
        name: "Store",
        slug: "",
      },
      itemCount: Array.isArray(order.items) ? order.items.length : 0,
      total: roundCurrency(order.total),
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      createdAt: order.createdAt.toISOString(),
    };
  });

  return {
    kpis: totals,
    recentOrders,
  };
}
