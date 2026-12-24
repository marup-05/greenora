"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  Clock,
  Package,
  RefreshCw,
  ShoppingBag,
  Store,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  AdminOrderStatusChart,
  AdminRevenueTrendChart,
} from "@/components/admin/admin-charts";
import {
  buttonOutlineClass,
  EASE_OUT_EXPO,
  ErrorState,
  PageHeader,
  Panel,
  Skeleton,
} from "@/components/manager/manager-ui";
import { Button } from "@/components/ui/button";
import type { AdminDashboard, DashboardDays } from "@/lib/admin-types";
import { apiRequest, getErrorMessage } from "@/lib/api";
import { formatCurrency, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const RANGE_OPTIONS: Array<{ value: DashboardDays; label: string }> = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

interface StatCardProps {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  tone?: "green" | "amber" | "blue" | "slate";
  index: number;
}

const STAT_TONE_CLASSES: Record<NonNullable<StatCardProps["tone"]>, string> = {
  green: "bg-primary-soft text-primary",
  amber: "bg-tone-amber-bg text-tone-amber-text",
  blue: "bg-tone-blue-bg text-tone-blue-text",
  slate: "bg-muted text-foreground",
};

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "green",
  index,
}: StatCardProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={
        prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }
      }
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.32,
        delay: index * 0.04,
        ease: EASE_OUT_EXPO,
      }}
      className="rounded-2xl border border-border bg-card p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="mt-2 truncate text-2xl font-bold tracking-tight text-foreground">
            {value}
          </p>
        </div>
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            STAT_TONE_CLASSES[tone],
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
    </motion.div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <Skeleton key={idx} className="h-32 w-full rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Skeleton className="h-80 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export default function AdminOverviewPage() {
  const [days, setDays] = useState<DashboardDays>(30);
  const [data, setData] = useState<AdminDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [reloadTick, setReloadTick] = useState(0);

  const loadDashboard = useCallback(async (selectedDays: DashboardDays) => {
    setRefreshing(true);
    setError(null);

    try {
      const result = await apiRequest<AdminDashboard>(
        `/dashboards/admin?days=${selectedDays}`,
      );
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

    apiRequest<AdminDashboard>(`/dashboards/admin?days=${days}`)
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
  }, [days, reloadTick]);

  const kpis = data?.kpis;

  const stats: StatCardProps[] = kpis
    ? [
        {
          label: "Total Customers",
          value: formatNumber(kpis.totalCustomers),
          hint: "Registered customer accounts",
          icon: Users,
          tone: "blue",
          index: 0,
        },
        {
          label: "Store Managers",
          value: formatNumber(kpis.totalManagers),
          hint: "Accounts with MANAGER role",
          icon: UserCheck,
          tone: "green",
          index: 1,
        },
        {
          label: "Stores",
          value: formatNumber(kpis.totalStores),
          hint: "Total stores on Greenora",
          icon: Store,
          tone: "slate",
          index: 2,
        },
        {
          label: "Products",
          value: formatNumber(kpis.totalProducts),
          hint: "Catalog items across all stores",
          icon: Package,
          tone: "slate",
          index: 3,
        },
        {
          label: "Orders",
          value: formatNumber(kpis.totalOrders),
          hint: "All-time store orders",
          icon: ShoppingBag,
          tone: "blue",
          index: 4,
        },
        {
          label: "Pending Orders",
          value: formatNumber(kpis.pendingOrders),
          hint: "Awaiting confirmation",
          icon: Clock,
          tone: "amber",
          index: 5,
        },
        {
          label: "Delivered Orders",
          value: formatNumber(kpis.deliveredOrders),
          hint: "Successfully fulfilled",
          icon: CheckCircle2,
          tone: "green",
          index: 6,
        },
        {
          label: "Verified Revenue",
          value: formatCurrency(kpis.verifiedRevenue),
          hint:
            data.revenueSource === "payments"
              ? "From successful payments only"
              : "Deduplicated paid checkout totals",
          icon: Banknote,
          tone: "green",
          index: 7,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin Overview"
        title="Platform Dashboard"
        description="Live statistics, verified payment revenue, and order status distribution across all Greenora stores."
        actions={
          <>
            <div
              role="group"
              aria-label="Chart date range"
              className="inline-flex items-center rounded-xl border border-border bg-card p-1"
            >
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setDays(option.value)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    days === option.value
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => void loadDashboard(days)}
              disabled={loading || refreshing}
              className={buttonOutlineClass}
            >
              <RefreshCw
                className={cn("size-4", refreshing && "animate-spin")}
                aria-hidden="true"
              />
              Refresh
            </Button>
          </>
        }
      />

      {loading && !data ? (
        <OverviewSkeleton />
      ) : error && !data ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true);
            setError(null);
            setReloadTick((t) => t + 1);
          }}
        />
      ) : data ? (
        <div className="space-y-6">
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-xs font-medium text-destructive"
            >
              Failed to refresh latest data: {error}
            </div>
          ) : null}

          <section aria-label="Key platform statistics">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {stats.map((stat) => (
                <StatCard key={stat.label} {...stat} />
              ))}
            </div>
          </section>

          <section
            aria-label="Analytics charts"
            className="grid gap-6 xl:grid-cols-2"
          >
            <AdminRevenueTrendChart data={data} />
            <AdminOrderStatusChart data={data} />
          </section>

          <Panel>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Quick admin actions
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Manage store manager access and audit checkout transactions.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/admin/managers"
                  className={cn(
                    "inline-flex items-center",
                    buttonOutlineClass,
                  )}
                >
                  Manage Store Managers
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/admin/transactions"
                  className={cn(
                    "inline-flex items-center",
                    buttonOutlineClass,
                  )}
                >
                  View Transactions
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
