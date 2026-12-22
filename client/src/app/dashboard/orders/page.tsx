"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { RefreshCw, ShoppingBag, Store, XCircle } from "lucide-react";
import {
  buttonOutlineClass,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  inputClass,
  OrderStatusBadge,
  PageHeader,
  Pagination,
  Panel,
  PaymentStatusBadge,
  selectClass,
  Skeleton,
} from "@/components/manager/manager-ui";
import { Button } from "@/components/ui/button";
import { apiRequest, getErrorMessage } from "@/lib/api";
import type {
  CustomerOrder,
  CustomerOrdersResponse,
} from "@/lib/customer-types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { ORDER_STATUS_OPTIONS } from "@/lib/manager-constants";
import type { OrderStatus } from "@/lib/manager-types";
import { cn } from "@/lib/utils";

export default function CustomerOrdersPage() {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<"ALL" | OrderStatus>("ALL");
  const [data, setData] = useState<CustomerOrdersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [cancelTarget, setCancelTarget] = useState<CustomerOrder | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const refresh = useCallback(
    async (currentPage: number, status: "ALL" | OrderStatus) => {
      setRefreshing(true);
      setError(null);
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: "10",
      });
      if (status !== "ALL") params.set("orderStatus", status);
      try {
        const result = await apiRequest<CustomerOrdersResponse>(
          `/orders/me?${params.toString()}`,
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
      limit: "10",
    });
    if (statusFilter !== "ALL") params.set("orderStatus", statusFilter);

    apiRequest<CustomerOrdersResponse>(`/orders/me?${params.toString()}`)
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
  }, [page, statusFilter, reloadTick]);

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiRequest(`/orders/${cancelTarget.id}/cancel`, {
        method: "PATCH",
        body: cancelReason.trim() ? { reason: cancelReason.trim() } : {},
      });
      toast.success(
        `Order ${cancelTarget.orderNumber} cancelled and stock restored.`,
      );
      setCancelTarget(null);
      setCancelReason("");
      await refresh(page, statusFilter);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Orders"
        title="My Orders"
        description="View your order history, payment status, and cancel pending orders before store confirmation."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={() => void refresh(page, statusFilter)}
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
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            Only <span className="font-semibold text-foreground">Pending</span>{" "}
            orders are eligible for cancellation.
          </p>
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as "ALL" | OrderStatus);
              setPage(1);
            }}
            aria-label="Filter orders by status"
            className={cn(selectClass, "sm:w-56")}
          >
            <option value="ALL">All order statuses</option>
            {ORDER_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-xl" />
            ))}
          </div>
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
            icon={ShoppingBag}
            title="No orders found"
            description={
              statusFilter !== "ALL"
                ? "No orders match the selected status filter."
                : "You have not placed any orders yet."
            }
            action={
              <Link
                href="/shop"
                className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover"
              >
                Browse Shop
              </Link>
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <th className="pb-3 pr-4">Order Number</th>
                    <th className="pb-3 pr-4">Store</th>
                    <th className="pb-3 pr-4">Date</th>
                    <th className="pb-3 pr-4 text-right">Amount</th>
                    <th className="pb-3 pr-4">Payment</th>
                    <th className="pb-3 pr-4">Order Status</th>
                    <th className="pb-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {items.map((order) => (
                    <tr key={order.id} className="hover:bg-surface/60">
                      <td className="py-3.5 pr-4">
                        <span className="font-mono text-xs font-semibold text-foreground">
                          {order.orderNumber}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">
                          {order.items.length} item
                          {order.items.length === 1 ? "" : "s"}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4">
                        <span className="inline-flex items-center gap-1.5 text-foreground">
                          <Store
                            className="size-3.5 text-muted-foreground"
                            aria-hidden="true"
                          />
                          {order.store.name}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateTime(order.createdAt)}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-semibold tabular-nums text-foreground">
                        {formatCurrency(order.total)}
                      </td>
                      <td className="py-3.5 pr-4">
                        <PaymentStatusBadge status={order.paymentStatus} />
                      </td>
                      <td className="py-3.5 pr-4">
                        <OrderStatusBadge status={order.orderStatus} />
                      </td>
                      <td className="py-3.5 text-right">
                        {order.orderStatus === "PENDING" ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setCancelTarget(order);
                              setCancelReason("");
                            }}
                            className="h-8 gap-1.5 rounded-lg border-destructive/30 px-3 text-xs font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive"
                          >
                            <XCircle className="size-3.5" aria-hidden="true" />
                            Cancel
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 md:hidden">
              {items.map((order) => (
                <div
                  key={order.id}
                  className="rounded-xl border border-border bg-surface/40 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-semibold text-foreground">
                        {order.orderNumber}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {order.store.name} · {formatDateTime(order.createdAt)}
                      </p>
                    </div>
                    <span className="font-bold tabular-nums text-foreground">
                      {formatCurrency(order.total)}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      <PaymentStatusBadge status={order.paymentStatus} />
                      <OrderStatusBadge status={order.orderStatus} />
                    </div>
                    {order.orderStatus === "PENDING" ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setCancelTarget(order);
                          setCancelReason("");
                        }}
                        className="h-8 gap-1 rounded-lg border-destructive/30 px-2.5 text-xs font-semibold text-destructive hover:bg-destructive/10"
                      >
                        Cancel
                      </Button>
                    ) : null}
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
      </Panel>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel this order?"
        description={`Order ${cancelTarget?.orderNumber ?? ""} will be cancelled and its reserved product stock will be restored automatically.`}
        confirmLabel="Cancel Order"
        destructive
        loading={cancelling}
        onConfirm={() => void handleConfirmCancel()}
        onCancel={() => {
          if (!cancelling) {
            setCancelTarget(null);
            setCancelReason("");
          }
        }}
      >
        <input
          type="text"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="Optional reason for cancellation"
          maxLength={300}
          className={inputClass}
        />
      </ConfirmDialog>
    </div>
  );
}
