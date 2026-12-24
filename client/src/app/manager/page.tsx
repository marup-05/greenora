"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Clock,
  Package,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  Store,
  TrendingUp,
  Wallet,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  InventoryStatusBarChart,
  OrderStatusDonutChart,
  RevenueAreaChart,
} from "@/components/manager/dashboard-charts";
import {
  EASE_OUT_EXPO,
  ErrorState,
  OrderStatusBadge,
  PageHeader,
  Panel,
  PanelHeading,
  PaymentStatusBadge,
  Skeleton,
  StoreStatusBadge,
  buttonOutlineClass,
} from "@/components/manager/manager-ui";
import { apiRequest, getErrorMessage, isNoStoreError } from "@/lib/api";
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  formatStatusLabel,
} from "@/lib/format";
import {
  PAYMENT_STATUS_OPTIONS,
} from "@/lib/manager-constants";
import type { DashboardDays, ManagerDashboard } from "@/lib/manager-types";
import { cn } from "@/lib/utils";

const DAY_OPTIONS: DashboardDays[] = [7, 30, 90];

function buildEmptyDashboard(days: DashboardDays): ManagerDashboard {
  const to = new Date();
  const from = new Date(to.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  from.setUTCHours(0, 0, 0, 0);
  return {
    range: { days, from: from.toISOString(), to: to.toISOString() },
    store: { id: "", name: "", slug: "", status: "PENDING" },
    kpis: {
      totalProducts: 0,
      activeProducts: 0,
      inactiveProducts: 0,
      inStockCount: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      totalStockUnits: 0,
      inventoryValue: 0,
      totalOrders: 0,
      pendingOrders: 0,
      ordersByStatus: {
        PENDING: 0,
        CONFIRMED: 0,
        PROCESSING: 0,
        READY_FOR_DELIVERY: 0,
        OUT_FOR_DELIVERY: 0,
        DELIVERED: 0,
        CANCELLED: 0,
      },
      paymentsByStatus: {
        UNPAID: { count: 0, amount: 0 },
        PENDING: { count: 0, amount: 0 },
        PAID: { count: 0, amount: 0 },
        FAILED: { count: 0, amount: 0 },
        CANCELLED: { count: 0, amount: 0 },
        REFUND_PENDING: { count: 0, amount: 0 },
        REFUNDED: { count: 0, amount: 0 },
      },
      ordersInRange: 0,
      pendingOrdersInRange: 0,
      storeRevenue: 0,
      paidOrders: 0,
      paidUnits: 0,
      lifetimeRevenue: 0,
      totalPaidOrders: 0,
    },
    revenueSeries: [],
    topProducts: [],
    recentOrders: [],
    lowStockProducts: [],
    outOfStockProducts: [],
  };
}

function StatCard({
  icon: Icon,
  label,
  value,
  helper,
  footnote,
  delay,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  helper: string;
  footnote?: string;
  delay: number;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={
        prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }
      }
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay, ease: EASE_OUT_EXPO }}
      className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p
            className="mt-2 break-words text-xl font-bold tracking-tight text-foreground sm:text-2xl"
            title={value}
          >
            {value}
          </p>
        </div>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-xs font-medium text-muted-foreground">{helper}</p>
      {footnote ? (
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          {footnote}
        </p>
      ) : null}
    </motion.div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading dashboard">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-5 w-28 rounded-full" />
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-10 w-64 rounded-xl" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="h-36 w-full rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-44 w-full rounded-2xl" />
      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <Skeleton className="h-80 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <Skeleton className="h-80 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export default function ManagerOverviewPage() {
  const [days, setDays] = useState<DashboardDays>(30);
  const [dashboard, setDashboard] = useState<ManagerDashboard | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noStore, setNoStore] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const prefersReducedMotion = useReducedMotion();
  const requestKey = `${days}:${refreshKey}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    apiRequest<ManagerDashboard>(`/dashboards/manager?days=${days}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!active) return;
        setDashboard(data);
        setError(null);
        setNoStore(false);
      })
      .catch((requestError: unknown) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          return;
        }
        if (!active) return;
        setDashboard(null);
        setNoStore(isNoStoreError(requestError));
        setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [days, refreshKey, requestKey]);

  const refresh = () => setRefreshKey((value) => value + 1);

  if (loading) {
    return <OverviewSkeleton />;
  }

  if (error && !noStore) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Store Manager"
          title="Overview"
          description="Track your store performance with live data from MongoDB."
        />
        <ErrorState
          title="Unable to load dashboard"
          message={error}
          onRetry={refresh}
        />
      </div>
    );
  }

  const effectiveDashboard = dashboard ?? buildEmptyDashboard(days);
  const { kpis, store } = effectiveDashboard;
  const hasInventoryAlerts =
    effectiveDashboard.lowStockProducts.length > 0 ||
    effectiveDashboard.outOfStockProducts.length > 0;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Store Manager"
        title="Overview"
        description={
          noStore
            ? "Your store analytics will appear here once an administrator assigns your store."
            : `Live performance snapshot for ${store.name}. Analytics are aggregated server-side from your store's MongoDB data.`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Analytics period"
              className="inline-flex rounded-xl border border-border bg-card p-1 shadow-xs"
            >
              {DAY_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setDays(option)}
                  aria-pressed={days === option}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    days === option
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {option} days
                </button>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={refresh}
              className={buttonOutlineClass}
              aria-label="Refresh dashboard"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Refresh
            </Button>
          </div>
        }
      />

      {noStore ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-tone-amber-border bg-tone-amber-bg p-4 text-sm text-tone-amber-text sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <Store className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              <strong>No store assigned yet.</strong>{" "}
              {error ??
                "An administrator needs to assign an active store to your manager account before store metrics can populate."}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={refresh}
            className={buttonOutlineClass}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Check again
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <StoreStatusBadge status={store.status} />
          <span>
            Showing {formatDateTime(effectiveDashboard.range.from)} –{" "}
            {formatDateTime(effectiveDashboard.range.to)}
          </span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Package}
          label="Total Products"
          value={formatNumber(kpis.totalProducts)}
          helper={`${formatNumber(kpis.activeProducts)} active · ${formatNumber(kpis.inactiveProducts)} inactive`}
          footnote={`Inventory value: ${formatCurrency(kpis.inventoryValue)}`}
          delay={0}
        />
        <StatCard
          icon={PackageCheck}
          label="Available Products"
          value={formatNumber(kpis.inStockCount)}
          helper={`${formatNumber(kpis.totalStockUnits)} total stock units on hand`}
          footnote="Products with stock greater than 0"
          delay={0.04}
        />
        <StatCard
          icon={AlertTriangle}
          label="Low Stock Products"
          value={formatNumber(kpis.lowStockCount)}
          helper="At or below low-stock threshold"
          footnote="Restock soon to avoid stockouts"
          delay={0.08}
        />
        <StatCard
          icon={XCircle}
          label="Out of Stock Products"
          value={formatNumber(kpis.outOfStockCount)}
          helper="Products with 0 stock remaining"
          footnote="Unavailable for new customer orders"
          delay={0.12}
        />
        <StatCard
          icon={ShoppingBag}
          label="Total Orders"
          value={formatNumber(kpis.totalOrders)}
          helper={`${formatNumber(kpis.ordersInRange)} orders in last ${effectiveDashboard.range.days} days`}
          footnote="All orders assigned to your store"
          delay={0.16}
        />
        <StatCard
          icon={Clock}
          label="Pending Orders"
          value={formatNumber(kpis.pendingOrders)}
          helper={`${formatNumber(kpis.pendingOrdersInRange)} pending in last ${effectiveDashboard.range.days} days`}
          footnote="Awaiting confirmation or cancellation"
          delay={0.2}
        />
        <StatCard
          icon={CheckCircle2}
          label="Completed Orders"
          value={formatNumber(kpis.ordersByStatus.DELIVERED ?? 0)}
          helper="Orders marked as delivered"
          footnote={`${formatNumber(kpis.ordersByStatus.CANCELLED ?? 0)} cancelled orders`}
          delay={0.24}
        />
        <StatCard
          icon={Wallet}
          label="Total Sales"
          value={formatCurrency(kpis.lifetimeRevenue)}
          helper={`${formatCurrency(kpis.storeRevenue)} in last ${effectiveDashboard.range.days} days`}
          footnote={`${formatNumber(kpis.totalPaidOrders)} lifetime paid orders · ${formatNumber(kpis.paidOrders)} in period`}
          delay={0.28}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <OrderStatusDonutChart data={effectiveDashboard} />
        <InventoryStatusBarChart data={effectiveDashboard} />
      </div>

      <Panel>
        <PanelHeading
          title="Payments by status"
          description="Payment breakdown across all orders for your store."
          action={
            <Link
              href="/manager/orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-hover focus-visible:outline-none focus-visible:underline"
            >
              Manage orders
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          }
        />
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {PAYMENT_STATUS_OPTIONS.map((option) => {
            const entry = kpis.paymentsByStatus[option.value] ?? {
              count: 0,
              amount: 0,
            };
            return (
              <div
                key={option.value}
                className="flex items-center justify-between gap-2 rounded-xl border border-border/70 px-3 py-2"
              >
                <PaymentStatusBadge status={option.value} />
                <div className="text-right">
                  <p className="text-xs font-semibold text-foreground">
                    {formatNumber(entry.count)} order
                    {entry.count === 1 ? "" : "s"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatCurrency(entry.amount)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <RevenueAreaChart data={effectiveDashboard} />

        <Panel className="min-w-0">
          <PanelHeading
            title="Top products"
            description="Best sellers in this period from paid orders."
          />
          {effectiveDashboard.topProducts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface/60 px-4 py-10 text-center">
              <TrendingUp
                className="mx-auto size-6 text-muted-foreground"
                aria-hidden="true"
              />
              <p className="mt-2 text-sm font-medium text-foreground">
                No paid sales yet
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Top-selling products will appear after paid orders are
                recorded.
              </p>
            </div>
          ) : (
            <ol className="space-y-2.5">
              {effectiveDashboard.topProducts.map((product, index) => (
                <li
                  key={product.productId}
                  className="flex items-center gap-3 rounded-xl border border-border/70 p-2.5"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-xs font-bold text-primary">
                    {index + 1}
                  </span>
                  <span className="size-11 shrink-0 overflow-hidden rounded-lg border border-border bg-surface">
                    {product.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.imageUrl}
                        alt=""
                        className="size-full object-cover"
                      />
                    ) : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {product.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatNumber(product.quantitySold)} {product.unit} sold ·{" "}
                      {formatNumber(product.orderCount)} order
                      {product.orderCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold text-primary">
                    {formatCurrency(product.revenue)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <Panel className="min-w-0">
          <PanelHeading
            title="Recent orders"
            description="The latest orders placed with your store."
            action={
              <Link
                href="/manager/orders"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-hover focus-visible:outline-none focus-visible:underline"
              >
                View all
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            }
          />
          {effectiveDashboard.recentOrders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface/60 px-4 py-10 text-center">
              <ShoppingBag
                className="mx-auto size-6 text-muted-foreground"
                aria-hidden="true"
              />
              <p className="mt-2 text-sm font-medium text-foreground">
                No orders yet
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                New customer orders for your store will show up here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {effectiveDashboard.recentOrders.map((order) => (
                <li
                  key={order.orderId}
                  className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-foreground">
                        {order.orderNumber}
                      </p>
                      <OrderStatusBadge status={order.orderStatus} />
                      <PaymentStatusBadge status={order.paymentStatus} />
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {order.deliveryInfo.name} ·{" "}
                      {order.items[0]?.productNameSnapshot ?? "Order item"}
                      {order.items.length > 1
                        ? ` +${order.items.length - 1} more`
                        : ""}{" "}
                      · {formatDateTime(order.createdAt)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-bold text-foreground sm:text-right">
                    {formatCurrency(order.total)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel className="min-w-0">
          <PanelHeading
            title="Inventory alerts"
            description="Products that are low or out of stock."
            action={
              <Link
                href="/manager/inventory"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-hover focus-visible:outline-none focus-visible:underline"
              >
                Manage stock
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            }
          />
          {!hasInventoryAlerts ? (
            <div className="rounded-xl border border-dashed border-border bg-surface/60 px-4 py-10 text-center">
              <Boxes
                className="mx-auto size-6 text-primary"
                aria-hidden="true"
              />
              <p className="mt-2 text-sm font-medium text-foreground">
                Inventory looks healthy
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                No products are currently low or out of stock.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {effectiveDashboard.outOfStockProducts.length > 0 ? (
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-tone-red-text">
                    <AlertTriangle className="size-3.5" aria-hidden="true" />
                    Out of stock ({kpis.outOfStockCount})
                  </p>
                  <ul className="space-y-2">
                    {effectiveDashboard.outOfStockProducts.map((product) => (
                      <li
                        key={product.productId}
                        className="flex items-center gap-2.5 rounded-xl border border-tone-red-border bg-tone-red-bg p-2"
                      >
                        <span className="size-9 shrink-0 overflow-hidden rounded-lg bg-card">
                          {product.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={product.imageUrl}
                              alt=""
                              className="size-full object-cover"
                            />
                          ) : null}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {product.name}
                          </p>
                          <p className="text-[11px] text-tone-red-text">
                            0 {product.unit} left
                          </p>
                        </div>
                        <Link
                          href="/manager/inventory"
                          className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-primary hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          Restock
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {effectiveDashboard.lowStockProducts.length > 0 ? (
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-tone-amber-text">
                    <AlertTriangle className="size-3.5" aria-hidden="true" />
                    Low stock ({kpis.lowStockCount})
                  </p>
                  <ul className="space-y-2">
                    {effectiveDashboard.lowStockProducts.map((product) => (
                      <li
                        key={product.productId}
                        className="flex items-center gap-2.5 rounded-xl border border-tone-amber-border bg-tone-amber-bg p-2"
                      >
                        <span className="size-9 shrink-0 overflow-hidden rounded-lg bg-card">
                          {product.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={product.imageUrl}
                              alt=""
                              className="size-full object-cover"
                            />
                          ) : null}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {product.name}
                          </p>
                          <p className="text-[11px] text-tone-amber-text">
                            {formatNumber(product.stock)} {product.unit} left ·
                            threshold {formatNumber(product.lowStockThreshold)}
                          </p>
                        </div>
                        <Link
                          href="/manager/inventory"
                          className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-primary hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          Restock
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </Panel>
      </div>

      <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
        <TrendingUp className="size-3.5" aria-hidden="true" />
        Revenue includes only orders with payment status{" "}
        <span className="font-semibold text-foreground">
          {formatStatusLabel("PAID")}
        </span>{" "}
        and excludes cancelled, failed, unpaid, pending and refunded payments.
        {prefersReducedMotion ? "" : " Charts animate subtly on load."}
      </p>
    </div>
  );
}
