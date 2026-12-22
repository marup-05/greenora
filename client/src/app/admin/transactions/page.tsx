"use client";

import { useCallback, useEffect, useState } from "react";
import { CreditCard, RefreshCw, Search } from "lucide-react";
import {
  Badge,
  buttonOutlineClass,
  EmptyState,
  ErrorState,
  inputClass,
  PageHeader,
  Pagination,
  Panel,
  selectClass,
  Skeleton,
} from "@/components/manager/manager-ui";
import { Button } from "@/components/ui/button";
import type {
  AdminTransactionItem,
  PaginatedResult,
  TransactionStatus,
} from "@/lib/admin-types";
import { apiRequest, getErrorMessage } from "@/lib/api";
import {
  formatCurrency,
  formatDateTime,
  formatStatusLabel,
} from "@/lib/format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";

const STATUS_FILTER_OPTIONS: Array<{
  value: "ALL" | TransactionStatus;
  label: string;
}> = [
  { value: "ALL", label: "All payment statuses" },
  { value: "PAID", label: "Paid" },
  { value: "PENDING", label: "Pending" },
  { value: "UNPAID", label: "Unpaid" },
  { value: "FAILED", label: "Failed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "EXPIRED", label: "Expired" },
  { value: "REFUND_PENDING", label: "Refund Pending" },
  { value: "REFUNDED", label: "Refunded" },
];

const STATUS_BADGE_TONE: Record<
  TransactionStatus,
  "green" | "amber" | "red" | "orange" | "violet" | "slate"
> = {
  PAID: "green",
  PENDING: "amber",
  UNPAID: "amber",
  FAILED: "red",
  CANCELLED: "red",
  EXPIRED: "slate",
  REFUND_PENDING: "orange",
  REFUNDED: "violet",
};

function TransactionsSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 6 }).map((_, idx) => (
        <Skeleton key={idx} className="h-16 w-full rounded-xl" />
      ))}
    </div>
  );
}

export default function AdminTransactionsPage() {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<"ALL" | TransactionStatus>(
    "ALL",
  );
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);

  const [data, setData] =
    useState<PaginatedResult<AdminTransactionItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [reloadTick, setReloadTick] = useState(0);

  const loadTransactions = useCallback(
    async (
      currentPage: number,
      status: "ALL" | TransactionStatus,
      search: string,
    ) => {
      setRefreshing(true);
      setError(null);

      const params = new URLSearchParams({
        page: String(currentPage),
        limit: "12",
      });
      if (status !== "ALL") params.set("status", status);
      if (search) params.set("search", search);

      try {
        const result = await apiRequest<PaginatedResult<AdminTransactionItem>>(
          `/admin/transactions?${params.toString()}`,
        );
        setData(result);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      page: String(page),
      limit: "12",
    });
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (debouncedSearch) params.set("search", debouncedSearch);

    apiRequest<PaginatedResult<AdminTransactionItem>>(
      `/admin/transactions?${params.toString()}`,
    )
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
  }, [page, statusFilter, debouncedSearch, reloadTick]);

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Manage Transactions"
        description="Audit checkout payments across Greenora. Multi-store checkouts are grouped into a single row so shared payment totals are never duplicated."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              void loadTransactions(page, statusFilter, debouncedSearch)
            }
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

      <Panel>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                setPage(1);
              }}
              placeholder="Search by transaction ID or order number..."
              aria-label="Search transactions"
              className={cn(inputClass, "pl-10")}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as "ALL" | TransactionStatus);
              setPage(1);
            }}
            aria-label="Filter by payment status"
            className={selectClass}
          >
            {STATUS_FILTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-5">
          {loading ? (
            <TransactionsSkeleton />
          ) : error ? (
            <ErrorState
              message={error}
              onRetry={() => {
                setLoading(true);
                setError(null);
                setReloadTick((t) => t + 1);
              }}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="No transactions found"
              description={
                debouncedSearch || statusFilter !== "ALL"
                  ? "No transactions match your current search or payment status filter."
                  : "Transactions will appear here once customers complete checkout."
              }
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <th className="pb-3 pr-4">Transaction ID</th>
                      <th className="pb-3 pr-4">Order Number</th>
                      <th className="pb-3 pr-4">Customer</th>
                      <th className="pb-3 pr-4 text-right">Amount</th>
                      <th className="pb-3 pr-4">Payment Status</th>
                      <th className="pb-3 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {items.map((txn) => (
                      <tr
                        key={txn.id}
                        className="transition-colors hover:bg-surface/60"
                      >
                        <td className="py-3.5 pr-4">
                          <span className="font-mono text-xs font-semibold text-foreground">
                            {txn.transactionId}
                          </span>
                          {txn.method ? (
                            <span className="mt-0.5 block text-[11px] text-muted-foreground">
                              {txn.method}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-3.5 pr-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs text-foreground">
                              {txn.orderNumbers.length > 0
                                ? txn.orderNumbers.join(", ")
                                : txn.orderNumber}
                            </span>
                            {txn.isMultiStore ? (
                              <Badge tone="blue">
                                {txn.orderNumbers.length} stores
                              </Badge>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="truncate font-medium text-foreground">
                            {txn.customer.name ?? "Customer"}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {txn.customer.email ?? "—"}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4 text-right font-semibold tabular-nums text-foreground">
                          {formatCurrency(txn.amount)}
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge
                            tone={STATUS_BADGE_TONE[txn.paymentStatus] ?? "slate"}
                          >
                            {formatStatusLabel(txn.paymentStatus)}
                          </Badge>
                        </td>
                        <td className="py-3.5 text-right text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateTime(txn.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {items.map((txn) => (
                  <div
                    key={txn.id}
                    className="rounded-xl border border-border bg-surface/40 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs font-semibold text-foreground">
                          {txn.transactionId}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {txn.customer.name ?? "Customer"}
                          {txn.customer.email ? ` · ${txn.customer.email}` : ""}
                        </p>
                      </div>
                      <Badge
                        tone={STATUS_BADGE_TONE[txn.paymentStatus] ?? "slate"}
                      >
                        {formatStatusLabel(txn.paymentStatus)}
                      </Badge>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-muted-foreground">
                          {txn.orderNumbers.length > 0
                            ? txn.orderNumbers.join(", ")
                            : txn.orderNumber}
                        </span>
                        {txn.isMultiStore ? (
                          <Badge tone="blue">
                            {txn.orderNumbers.length} stores
                          </Badge>
                        ) : null}
                      </div>
                      <span className="font-bold tabular-nums text-foreground">
                        {formatCurrency(txn.amount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {data?.meta ? (
                <Pagination
                  meta={data.meta}
                  onPageChange={setPage}
                  disabled={loading || refreshing}
                />
              ) : null}
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}
