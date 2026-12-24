"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShoppingBag,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import {
  buttonOutlineClass,
  EASE_OUT_EXPO,
  EmptyState,
  ErrorState,
  OrderStatusBadge,
  PageHeader,
  Panel,
  PanelHeading,
  PaymentStatusBadge,
  Skeleton,
} from "@/components/manager/manager-ui";
import { Button } from "@/components/ui/button";
import { apiRequest, getErrorMessage } from "@/lib/api";
import type { CustomerDashboard } from "@/lib/customer-types";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  tone: "blue" | "amber" | "green" | "red";
  index: number;
}

const TONE_CLASSES: Record<StatCardProps["tone"], string> = {
  blue: "bg-tone-blue-bg text-tone-blue-text",
  amber: "bg-tone-amber-bg text-tone-amber-text",
  green: "bg-primary-soft text-primary",
  red: "bg-tone-red-bg text-tone-red-text",
};

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone,
  index,
}: StatCardProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.04, ease: EASE_OUT_EXPO }}
      className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
            {value}
          </p>
        </div>
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            TONE_CLASSES[tone],
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
    </motion.div>
  );
}

export default function CustomerOverviewPage() {
  const [data, setData] = useState<CustomerDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const result = await apiRequest<CustomerDashboard>("/dashboards/customer");
      setData(result);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<CustomerDashboard>("/dashboards/customer")
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const kpis = data?.kpis;
  const recentOrders = data?.recentOrders ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Customer Dashboard"
        title="Welcome back"
        description="Track your recent grocery orders, check payment statuses, and manage your account."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={() => void refresh()}
            disabled={loading || refreshing}
            className={buttonOutlineClass}
          >
            <RefreshCw
              className={cn("size-4", refreshing && "animate-spin")}
              aria-hidden="true"
            />
            Refresh
          </Button>
        }
      />

      {loading && !data ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-32 w-full rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : error && !data ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true);
            setError(null);
            setReloadTick((t) => t + 1);
          }}
        />
      ) : kpis ? (
        <>
          <section
            aria-label="Order summary statistics"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <StatCard
              label="Total Orders"
              value={formatNumber(kpis.totalOrders)}
              hint="All-time orders placed"
              icon={ShoppingBag}
              tone="blue"
              index={0}
            />
            <StatCard
              label="Pending Orders"
              value={formatNumber(kpis.pendingOrders)}
              hint="Awaiting store confirmation"
              icon={Clock}
              tone="amber"
              index={1}
            />
            <StatCard
              label="Completed Orders"
              value={formatNumber(kpis.completedOrders)}
              hint="Delivered to your address"
              icon={CheckCircle2}
              tone="green"
              index={2}
            />
            <StatCard
              label="Cancelled Orders"
              value={formatNumber(kpis.cancelledOrders)}
              hint="Cancelled before dispatch"
              icon={XCircle}
              tone="red"
              index={3}
            />
          </section>

          <Panel>
            <PanelHeading
              title="Recent orders"
              description="Your 5 most recent orders across Greenora stores."
              action={
                <Link
                  href="/dashboard/orders"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  View all orders
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              }
            />

            {recentOrders.length === 0 ? (
              <EmptyState
                icon={ShoppingBag}
                title="No orders yet"
                description="Browse fresh groceries from Greenora stores and place your first order."
                action={
                  <Link
                    href="/shop"
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover"
                  >
                    Browse Shop
                  </Link>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <th className="pb-3 pr-4">Order</th>
                      <th className="pb-3 pr-4">Store</th>
                      <th className="pb-3 pr-4">Date</th>
                      <th className="pb-3 pr-4 text-right">Amount</th>
                      <th className="pb-3 pr-4">Payment</th>
                      <th className="pb-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {recentOrders.map((order) => (
                      <tr key={order.id} className="hover:bg-surface/60">
                        <td className="py-3 pr-4 font-mono text-xs font-semibold text-foreground">
                          {order.orderNumber}
                        </td>
                        <td className="py-3 pr-4 text-foreground">
                          {order.store.name}
                        </td>
                        <td className="py-3 pr-4 text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateTime(order.createdAt)}
                        </td>
                        <td className="py-3 pr-4 text-right font-semibold tabular-nums text-foreground">
                          {formatCurrency(order.total)}
                        </td>
                        <td className="py-3 pr-4">
                          <PaymentStatusBadge status={order.paymentStatus} />
                        </td>
                        <td className="py-3">
                          <OrderStatusBadge status={order.orderStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      ) : null}
    </div>
  );
}
