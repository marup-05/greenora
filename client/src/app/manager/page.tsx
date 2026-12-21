"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Package,
  RefreshCw,
  ShoppingBag,
  Store,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  EASE_OUT_EXPO,
  EmptyState,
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
  formatShortDate,
  formatStatusLabel,
} from "@/lib/format";
import {
  ORDER_STATUS_OPTIONS,
  PAYMENT_STATUS_OPTIONS,
} from "@/lib/manager-constants";
import type { DashboardDays, ManagerDashboard } from "@/lib/manager-types";
import { cn } from "@/lib/utils";

const DAY_OPTIONS: DashboardDays[] = [7, 30, 90];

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
        {Array.from({ length: 4 }).map((_, index) => (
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

function RevenueChart({ data }: { data: ManagerDashboard }) {
  const prefersReducedMotion = useReducedMotion();
  const series = data.revenueSeries;
  const maxRevenue = Math.max(...series.map((point) => point.revenue), 0);
  const hasRevenue = maxRevenue > 0;
  const showEvery = series.length > 45 ? 15 : series.length > 14 ? 5 : 1;
  const totalRevenue = data.kpis.storeRevenue;

  return (
    <Panel className="min-w-0">
      <PanelHeading
        title="Revenue trend"
        description="Paid, non-cancelled orders only. Unpaid, pending, failed, refunded and cancelled payments are excluded."
        action={
          <span className="rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-semibold text-primary">
            Last {data.range.days} days
          </span>
        }
      />
      <div
        role="img"
        aria-label={`Revenue chart for the last ${data.range.days} days. Total paid revenue is ${formatCurrency(totalRevenue)} from ${data.kpis.paidOrders} paid orders.`}
        className="relative rounded-xl border border-border/70 bg-surface/60 px-3 pb-2 pt-6"
      >
        <div className="pointer-events-none absolute inset-x-3 top-6 bottom-9 flex flex-col justify-between">
          <span className="border-t border-dashed border-border/80" />
          <span className="border-t border-dashed border-border/80" />
          <span className="border-t border-dashed border-border/80" />
          <span className="border-t border-border/80" />
        </div>

        {!hasRevenue ? (
          <div className="relative flex h-52 items-center justify-center">
            <p className="rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-muted-foreground shadow-xs">
              No paid revenue recorded in this period yet.
            </p>
          </div>
        ) : (
          <div className="relative flex h-52 items-end gap-1 overflow-x-auto pb-0">
            {series.map((point, index) => {
              const ratio = point.revenue / maxRevenue;
              const heightPercent = Math.max(ratio * 100, point.revenue > 0 ? 5 : 1.5);
              return (
                <div
                  key={point.date}
                  className="group flex h-full min-w-[6px] flex-1 flex-col items-center justify-end"
                  title={`${formatShortDate(point.date)}: ${formatCurrency(point.revenue)} from ${point.orders} paid order${point.orders === 1 ? "" : "s"}`}
                >
                  <motion.div
                    initial={
                      prefersReducedMotion ? { scaleY: 1 } : { scaleY: 0 }
                    }
                    animate={{ scaleY: 1 }}
                    transition={{
                      duration: 0.45,
                      delay: Math.min(index * 0.012, 0.35),
                      ease: EASE_OUT_EXPO,
                    }}
                    style={{
                      height: `${heightPercent}%`,
                      transformOrigin: "bottom",
                    }}
                    className={cn(
                      "w-full max-w-8 rounded-t-md transition-colors",
                      point.revenue > 0
                        ? "bg-primary group-hover:bg-primary-hover"
                        : "bg-muted",
                    )}
                  />
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-2 flex h-5 items-center justify-between text-[10px] font-medium text-muted-foreground">
          {series.length > 0 ? (
            <>
              <span>{formatShortDate(series[0].date)}</span>
              {series.length > 2 ? (
                <span className="hidden sm:inline">
                  {formatShortDate(series[Math.floor(series.length / 2)].date)}
                </span>
              ) : null}
              <span>{formatShortDate(series[series.length - 1].date)}</span>
            </>
          ) : (
            <span>No data</span>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-primary" aria-hidden="true" />
          Paid order revenue
        </span>
        <span>
          {showEvery > 1
            ? `Hover or focus a bar for daily detail · ${series.length} days`
            : `${series.length} days`}
        </span>
      </div>
    </Panel>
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

  if (noStore) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Store Manager"
          title="Overview"
          description="Your store analytics will appear here once an administrator assigns your store."
        />
        <EmptyState
          icon={Store}
          title="No store assigned yet"
          description={error ?? "An administrator needs to assign an active store to your manager account before you can manage products and orders."}
          action={
            <Button
              type="button"
              variant="outline"
              onClick={refresh}
              className={buttonOutlineClass}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Check again
            </Button>
          }
        />
      </div>
    );
  }

  if (error || !dashboard) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Store Manager"
          title="Overview"
          description="Track your store performance with live data from MongoDB."
        />
        <ErrorState
          title="Unable to load dashboard"
          message={error ?? "Dashboard data is unavailable."}
          onRetry={refresh}
        />
      </div>
    );
  }

  const { kpis, store } = dashboard;
  const hasInventoryAlerts =
    dashboard.lowStockProducts.length > 0 ||
    dashboard.outOfStockProducts.length > 0;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Store Manager"
        title="Overview"
        description={`Live performance snapshot for ${store.name}. Analytics are aggregated server-side from your store's MongoDB data.`}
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

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <StoreStatusBadge status={store.status} />
        <span>
          Showing {formatDateTime(dashboard.range.from)} –{" "}
          {formatDateTime(dashboard.range.to)}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Wallet}
          label="Revenue"
          value={formatCurrency(kpis.storeRevenue)}
          helper={`${formatNumber(kpis.paidOrders)} paid orders · ${formatNumber(kpis.paidUnits)} units`}
          footnote={`Lifetime paid revenue: ${formatCurrency(kpis.lifetimeRevenue)} across ${formatNumber(kpis.totalPaidOrders)} orders`}
          delay={0}
        />
        <StatCard
          icon={ShoppingBag}
          label="Orders in period"
          value={formatNumber(kpis.ordersInRange)}
          helper={`${formatNumber(kpis.pendingOrdersInRange)} pending in this period`}
          footnote={`${formatNumber(kpis.totalOrders)} total orders · ${formatNumber(kpis.pendingOrders)} currently pending`}
          delay={0.05}
        />
        <StatCard
          icon={Package}
          label="Active products"
          value={formatNumber(kpis.activeProducts)}
          helper={`${formatNumber(kpis.totalProducts)} total products · ${formatNumber(kpis.inactiveProducts)} inactive`}
          footnote={`${formatNumber(kpis.inStockCount)} in stock · ${formatNumber(kpis.lowStockCount)} low · ${formatNumber(kpis.outOfStockCount)} out of stock`}
          delay={0.1}
        />
        <StatCard
          icon={Boxes}
          label="Inventory value"
          value={formatCurrency(kpis.inventoryValue)}
          helper={`${formatNumber(kpis.totalStockUnits)} stock units on hand`}
          footnote={`${formatNumber(kpis.lowStockCount)} low-stock and ${formatNumber(kpis.outOfStockCount)} out-of-stock products need attention`}
          delay={0.15}
        />
      </div>

      <Panel>
        <PanelHeading
          title="Order pipeline"
          description="Status-wise order counts and payment breakdown for your store."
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
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-7">
          {ORDER_STATUS_OPTIONS.map((option) => (
            <div
              key={option.value}
              className="rounded-xl border border-border/80 bg-surface/70 px-3 py-2.5"
            >
              <p className="text-[11px] font-medium text-muted-foreground">
                {option.label}
              </p>
              <p className="mt-1 text-lg font-bold text-foreground">
                {formatNumber(kpis.ordersByStatus[option.value] ?? 0)}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-5 border-t border-border pt-4">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Payments by status
          </p>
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
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <RevenueChart data={dashboard} />

        <Panel className="min-w-0">
          <PanelHeading
            title="Top products"
            description="Best sellers in this period from paid orders."
          />
          {dashboard.topProducts.length === 0 ? (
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
              {dashboard.topProducts.map((product, index) => (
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
          {dashboard.recentOrders.length === 0 ? (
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
              {dashboard.recentOrders.map((order) => (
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
              {dashboard.outOfStockProducts.length > 0 ? (
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-red-700">
                    <AlertTriangle className="size-3.5" aria-hidden="true" />
                    Out of stock ({kpis.outOfStockCount})
                  </p>
                  <ul className="space-y-2">
                    {dashboard.outOfStockProducts.map((product) => (
                      <li
                        key={product.productId}
                        className="flex items-center gap-2.5 rounded-xl border border-red-200/70 bg-red-50/60 p-2"
                      >
                        <span className="size-9 shrink-0 overflow-hidden rounded-lg bg-white">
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
                          <p className="text-[11px] text-red-700">
                            0 {product.unit} left
                          </p>
                        </div>
                        <Link
                          href="/manager/inventory"
                          className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-primary hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          Restock
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {dashboard.lowStockProducts.length > 0 ? (
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                    <AlertTriangle className="size-3.5" aria-hidden="true" />
                    Low stock ({kpis.lowStockCount})
                  </p>
                  <ul className="space-y-2">
                    {dashboard.lowStockProducts.map((product) => (
                      <li
                        key={product.productId}
                        className="flex items-center gap-2.5 rounded-xl border border-amber-200/70 bg-amber-50/60 p-2"
                      >
                        <span className="size-9 shrink-0 overflow-hidden rounded-lg bg-white">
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
                          <p className="text-[11px] text-amber-700">
                            {formatNumber(product.stock)} {product.unit} left ·
                            threshold {formatNumber(product.lowStockThreshold)}
                          </p>
                        </div>
                        <Link
                          href="/manager/inventory"
                          className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-primary hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
