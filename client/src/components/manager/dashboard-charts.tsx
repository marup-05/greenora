"use client";

import { useId } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  EASE_OUT_EXPO,
  Panel,
  PanelHeading,
} from "@/components/manager/manager-ui";
import {
  formatCurrency,
  formatNumber,
  formatShortDate,
} from "@/lib/format";
import { ORDER_STATUS_OPTIONS } from "@/lib/manager-constants";
import type { ManagerDashboard, OrderStatus } from "@/lib/manager-types";

const ORDER_STATUS_COLORS: Record<OrderStatus, string> = {
  PENDING: "#f59e0b",
  CONFIRMED: "#3b82f6",
  PROCESSING: "#8b5cf6",
  READY_FOR_DELIVERY: "#06b6d4",
  OUT_FOR_DELIVERY: "#0ea5e9",
  DELIVERED: "#16a34a",
  CANCELLED: "#ef4444",
};

export function RevenueAreaChart({ data }: { data: ManagerDashboard }) {
  const gradientId = useId();
  const prefersReducedMotion = useReducedMotion();
  const series = data.revenueSeries;
  const totalRevenue = data.kpis.storeRevenue;
  const maxRevenue = Math.max(...series.map((point) => point.revenue), 0);
  const hasRevenue = maxRevenue > 0;

  const width = 640;
  const height = 220;
  const padLeft = 16;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 18;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const points = series.map((point, index) => {
    const x =
      series.length <= 1
        ? padLeft + plotWidth / 2
        : padLeft + (index / (series.length - 1)) * plotWidth;
    const y = hasRevenue
      ? padTop + plotHeight - (point.revenue / maxRevenue) * plotHeight
      : padTop + plotHeight;
    return { ...point, x, y };
  });

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotHeight).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotHeight).toFixed(1)} Z`
      : "";

  return (
    <Panel className="min-w-0">
      <PanelHeading
        title="Revenue trend"
        description="Line & area view of paid, non-cancelled orders only. Unpaid, pending, failed, refunded and cancelled payments are excluded."
        action={
          <span className="rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-semibold text-primary">
            Last {data.range.days} days
          </span>
        }
      />

      <div
        role="img"
        aria-label={`Revenue area chart for the last ${data.range.days} days. Total paid revenue is ${formatCurrency(totalRevenue)} from ${data.kpis.paidOrders} paid orders.`}
        className="relative rounded-xl border border-border/70 bg-surface/60 px-3 pb-2 pt-4"
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-52 w-full overflow-visible"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[0, 0.33, 0.66, 1].map((ratio) => {
            const y = padTop + plotHeight * ratio;
            return (
              <line
                key={ratio}
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity={ratio === 1 ? 0.25 : 0.14}
                strokeDasharray={ratio === 1 ? undefined : "4 4"}
              />
            );
          })}

          {hasRevenue && areaPath ? (
            <motion.path
              d={areaPath}
              fill={`url(#${gradientId})`}
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            />
          ) : null}

          {hasRevenue && linePath ? (
            <motion.path
              d={linePath}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={
                prefersReducedMotion
                  ? { pathLength: 1, opacity: 1 }
                  : { pathLength: 0, opacity: 0.4 }
              }
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
            />
          ) : null}

          {hasRevenue
            ? points.map((pt) => (
                <circle
                  key={pt.date}
                  cx={pt.x}
                  cy={pt.y}
                  r={series.length <= 14 ? 4 : pt.revenue > 0 ? 3 : 0}
                  fill="var(--card)"
                  stroke="var(--primary)"
                  strokeWidth="2"
                  className="transition-all hover:opacity-100"
                >
                  <title>{`${formatShortDate(pt.date)}: ${formatCurrency(pt.revenue)} from ${pt.orders} paid order${pt.orders === 1 ? "" : "s"}`}</title>
                </circle>
              ))
            : null}
        </svg>

        {!hasRevenue ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <p className="rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-muted-foreground shadow-xs">
              No paid revenue recorded in this period yet.
            </p>
          </div>
        ) : null}

        <div className="mt-1 flex h-5 items-center justify-between text-[10px] font-medium text-muted-foreground">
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
          <span className="size-2.5 rounded-full bg-primary" aria-hidden="true" />
          Paid order revenue · Peak {formatCurrency(maxRevenue)}
        </span>
        <span>{series.length} days</span>
      </div>
    </Panel>
  );
}

export function OrderStatusDonutChart({ data }: { data: ManagerDashboard }) {
  const prefersReducedMotion = useReducedMotion();
  const totalOrders = data.kpis.totalOrders;
  const radius = 58;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  const segments = ORDER_STATUS_OPTIONS.map((option) => {
    const count = data.kpis.ordersByStatus[option.value] ?? 0;
    const ratio = totalOrders > 0 ? count / totalOrders : 0;
    return {
      status: option.value,
      label: option.label,
      count,
      ratio,
      color: ORDER_STATUS_COLORS[option.value],
    };
  });

  const nonZeroSegments = segments.filter((segment) => segment.count > 0);
  const arcs = nonZeroSegments.reduce<
    Array<(typeof nonZeroSegments)[number] & { dash: number; offset: number }>
  >((acc, segment) => {
    const dash = segment.ratio * circumference;
    const previousOffset =
      acc.length > 0 ? acc[acc.length - 1].offset - acc[acc.length - 1].dash : 0;
    acc.push({ ...segment, dash, offset: previousOffset });
    return acc;
  }, []);

  return (
    <Panel className="min-w-0">
      <PanelHeading
        title="Order status breakdown"
        description="Distribution of all orders assigned to your store by current status."
      />

      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        <div
          role="img"
          aria-label={`Order status donut chart showing ${formatNumber(totalOrders)} total orders.`}
          className="relative flex size-40 shrink-0 items-center justify-center"
        >
          <svg viewBox="0 0 156 156" className="size-full -rotate-90">
            <circle
              cx="78"
              cy="78"
              r={radius}
              fill="none"
              stroke="var(--muted)"
              strokeWidth={strokeWidth}
            />
            {arcs.map((segment) => (
              <motion.circle
                key={segment.status}
                cx="78"
                cy="78"
                r={radius}
                fill="none"
                stroke={segment.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${segment.dash} ${circumference}`}
                strokeDashoffset={segment.offset}
                initial={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }
                }
                animate={{ opacity: 1 }}
                transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
              >
                <title>{`${segment.label}: ${formatNumber(segment.count)} (${Math.round(segment.ratio * 100)}%)`}</title>
              </motion.circle>
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-2xl font-bold tracking-tight text-foreground">
              {formatNumber(totalOrders)}
            </span>
            <span className="text-[11px] font-medium text-muted-foreground">
              {totalOrders === 0 ? "No orders yet" : "Total orders"}
            </span>
          </div>
        </div>

        <ul className="grid w-full min-w-0 flex-1 gap-2 sm:grid-cols-2">
          {segments.map((segment) => (
            <li
              key={segment.status}
              className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-surface/50 px-3 py-2 text-xs"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: segment.color }}
                  aria-hidden="true"
                />
                <span className="truncate font-medium text-foreground">
                  {segment.label}
                </span>
              </span>
              <span className="shrink-0 font-semibold text-foreground">
                {formatNumber(segment.count)}
                <span className="ml-1 font-normal text-muted-foreground">
                  ({Math.round(segment.ratio * 100)}%)
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

export function InventoryStatusBarChart({ data }: { data: ManagerDashboard }) {
  const prefersReducedMotion = useReducedMotion();
  const { kpis } = data;

  const bars = [
    {
      label: "Available",
      count: kpis.inStockCount,
      color: "bg-primary",
      hint: "Stock > 0",
    },
    {
      label: "Low stock",
      count: kpis.lowStockCount,
      color: "bg-amber-500",
      hint: "At or below threshold",
    },
    {
      label: "Out of stock",
      count: kpis.outOfStockCount,
      color: "bg-red-500",
      hint: "Stock = 0",
    },
    {
      label: "Active",
      count: kpis.activeProducts,
      color: "bg-emerald-600",
      hint: "Visible in storefront",
    },
    {
      label: "Inactive",
      count: kpis.inactiveProducts,
      color: "bg-muted-foreground",
      hint: "Hidden from storefront",
    },
  ];

  const maxCount = Math.max(...bars.map((bar) => bar.count), 1);

  return (
    <Panel className="min-w-0">
      <PanelHeading
        title="Inventory status"
        description="Store-scoped product availability and visibility counts."
        action={
          <span className="rounded-full bg-surface px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
            {formatNumber(kpis.totalStockUnits)} total units
          </span>
        }
      />

      <div
        role="img"
        aria-label={`Inventory status bar chart: ${kpis.inStockCount} available, ${kpis.lowStockCount} low stock, ${kpis.outOfStockCount} out of stock.`}
        className="space-y-3"
      >
        {kpis.totalProducts === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-surface/60 px-3 py-2 text-xs text-muted-foreground">
            No products added to inventory yet. Bars will populate after your first product is added.
          </p>
        ) : null}
        {bars.map((bar, index) => {
          const widthPercent =
            bar.count > 0 ? Math.max((bar.count / maxCount) * 100, 4) : 0;
          return (
            <div key={bar.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">
                  {bar.label}{" "}
                  <span className="font-normal text-muted-foreground">
                    · {bar.hint}
                  </span>
                </span>
                <span className="font-bold text-foreground">
                  {formatNumber(bar.count)}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
                <motion.div
                  initial={
                    prefersReducedMotion
                      ? { scaleX: 1 }
                      : { scaleX: 0 }
                  }
                  animate={{ scaleX: 1 }}
                  transition={{
                    duration: 0.45,
                    delay: index * 0.05,
                    ease: EASE_OUT_EXPO,
                  }}
                  style={{
                    width: `${widthPercent}%`,
                    transformOrigin: "left",
                  }}
                  className={`h-full rounded-full ${bar.color}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
