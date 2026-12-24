"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Check,
  ChevronDown,
  ClipboardList,
  Loader2,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Search,
  Store,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  ConfirmDialog,
  EASE_OUT_EXPO,
  EmptyState,
  ErrorState,
  Field,
  OrderStatusBadge,
  PageHeader,
  Pagination,
  Panel,
  PaymentStatusBadge,
  Skeleton,
  buttonOutlineClass,
  inputClass,
  selectClass,
  textareaClass,
} from "@/components/manager/manager-ui";
import { apiRequest, getErrorMessage, isNoStoreError } from "@/lib/api";
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  formatStatusLabel,
} from "@/lib/format";
import {
  ORDER_STATUS_OPTIONS,
  PAYMENT_STATUS_OPTIONS,
  getNextOrderTransition,
} from "@/lib/manager-constants";
import type {
  Order,
  OrderPaymentStatus,
  OrderStatus,
  PaginatedResult,
  PaginationMeta,
} from "@/lib/manager-types";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";

type OrderStatusFilter = "all" | OrderStatus;
type PaymentStatusFilter = "all" | OrderPaymentStatus;

interface ActionState {
  orderId: string;
  target: OrderStatus;
}

const PAGE_LIMIT = 8;

function getAdvanceLabel(nextStatus: OrderStatus): string {
  switch (nextStatus) {
    case "CONFIRMED":
      return "Confirm order";
    case "PROCESSING":
      return "Start processing";
    case "READY_FOR_DELIVERY":
      return "Mark ready";
    case "OUT_FOR_DELIVERY":
      return "Out for delivery";
    case "DELIVERED":
      return "Mark delivered";
    default:
      return `Move to ${formatStatusLabel(nextStatus)}`;
  }
}

function OrdersSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading orders">
      <div className="space-y-2">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-24 w-full rounded-2xl" />
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-36 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

function OrderCard({
  order,
  expanded,
  onToggle,
  actionState,
  onAdvance,
  onCancel,
}: {
  order: Order;
  expanded: boolean;
  onToggle: () => void;
  actionState: ActionState | null;
  onAdvance: (order: Order, nextStatus: OrderStatus) => void;
  onCancel: (order: Order) => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const nextStatus = getNextOrderTransition(order.orderStatus);
  const canCancel = order.orderStatus === "PENDING";
  const busy = actionState?.orderId === order._id;
  const advancing = busy && actionState?.target === nextStatus;
  const detailsId = `order-details-${order._id}`;
  const moreItemsCount = Math.max(order.items.length - 1, 0);

  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-foreground">
                {order.orderNumber}
              </p>
              <OrderStatusBadge status={order.orderStatus} />
              <PaymentStatusBadge status={order.paymentStatus} />
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>{formatDateTime(order.createdAt)}</span>
              <span className="inline-flex items-center gap-1">
                <UserRound className="size-3.5" aria-hidden="true" />
                {order.deliveryInfo.name}
              </span>
              <span className="inline-flex items-center gap-1">
                <Phone className="size-3.5" aria-hidden="true" />
                {order.deliveryInfo.phone}
              </span>
            </p>
            <p className="mt-2 line-clamp-2 text-sm text-foreground">
              {order.items[0]?.productNameSnapshot ?? "Order item"}
              {moreItemsCount > 0 ? ` +${moreItemsCount} more item${moreItemsCount === 1 ? "" : "s"}` : ""}
            </p>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-4 lg:flex-col lg:items-end lg:justify-start">
            <p className="text-lg font-bold text-foreground">
              {formatCurrency(order.total)}
            </p>
            <p className="text-xs text-muted-foreground">
              {formatNumber(order.items.length)} item
              {order.items.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Button
            type="button"
            variant="outline"
            onClick={onToggle}
            aria-expanded={expanded}
            aria-controls={detailsId}
            className="h-10 gap-2 rounded-xl border-border bg-background px-3.5 text-xs font-semibold hover:bg-muted"
          >
            {expanded ? "Hide details" : "View details"}
            <ChevronDown
              className={cn(
                "size-4 transition-transform",
                expanded && "rotate-180",
              )}
              aria-hidden="true"
            />
          </Button>

          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {nextStatus ? (
              <Button
                type="button"
                onClick={() => onAdvance(order, nextStatus)}
                disabled={busy}
                className="h-10 gap-2 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover"
              >
                {advancing ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="size-4" aria-hidden="true" />
                )}
                {getAdvanceLabel(nextStatus)}
              </Button>
            ) : null}

            {canCancel ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => onCancel(order)}
                disabled={busy}
                className="h-10 gap-2 rounded-xl border-tone-red-border px-3.5 text-xs font-semibold text-tone-red-text hover:bg-tone-red-bg"
              >
                <X className="size-4" aria-hidden="true" />
                Cancel order
              </Button>
            ) : null}

            {!nextStatus && !canCancel ? (
              <span className="text-xs font-medium text-muted-foreground">
                {order.orderStatus === "DELIVERED"
                  ? "Delivered — no further actions"
                  : "Cancelled — no further actions"}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            id={detailsId}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { height: 0, opacity: 0 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { height: "auto", opacity: 1 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { height: 0, opacity: 0 }
            }
            transition={{
              duration: prefersReducedMotion ? 0.12 : 0.24,
              ease: EASE_OUT_EXPO,
            }}
            className="overflow-hidden border-t border-border bg-surface/60"
          >
            <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-2">
              <div className="rounded-xl border border-border bg-card p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Delivery details
                </h3>
                <dl className="mt-3 space-y-2.5 text-sm">
                  <div className="flex items-start gap-2">
                    <dt className="sr-only">Recipient</dt>
                    <UserRound
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <dd className="font-medium text-foreground">
                      {order.deliveryInfo.name}
                    </dd>
                  </div>
                  <div className="flex items-start gap-2">
                    <dt className="sr-only">Phone</dt>
                    <Phone
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <dd className="text-foreground">
                      {order.deliveryInfo.phone}
                    </dd>
                  </div>
                  <div className="flex items-start gap-2">
                    <dt className="sr-only">Address</dt>
                    <MapPin
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <dd className="leading-relaxed text-foreground">
                      {order.deliveryInfo.address}
                    </dd>
                  </div>
                  {order.deliveryInfo.note ? (
                    <div className="rounded-lg bg-surface px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        Note:{" "}
                      </span>
                      {order.deliveryInfo.note}
                    </div>
                  ) : null}
                </dl>

                {order.cancelReason ? (
                  <div className="mt-3 rounded-lg border border-tone-red-border bg-tone-red-bg px-3 py-2 text-xs leading-relaxed text-tone-red-text">
                    <span className="font-semibold">Cancellation reason: </span>
                    {order.cancelReason}
                  </div>
                ) : null}

                <p className="mt-3 break-all text-[11px] text-muted-foreground">
                  Order ID: {order._id}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Items ({order.items.length})
                </h3>
                <ul className="mt-3 space-y-3">
                  {order.items.map((item, index) => (
                    <li
                      key={`${item.productId}-${index}`}
                      className="flex items-start gap-2.5"
                    >
                      <span className="size-10 shrink-0 overflow-hidden rounded-lg border border-border bg-surface">
                        {item.imageUrlSnapshot ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.imageUrlSnapshot}
                            alt=""
                            className="size-full object-cover"
                          />
                        ) : (
                          <span className="flex size-full items-center justify-center text-muted-foreground">
                            <Package className="size-4" aria-hidden="true" />
                          </span>
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-foreground">
                          {item.productNameSnapshot}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {formatNumber(item.quantity)} {item.unitSnapshot} ×{" "}
                          {formatCurrency(item.unitPrice)}
                          {item.discountPercent > 0
                            ? ` · ${formatNumber(item.discountPercent)}% off`
                            : ""}
                        </p>
                      </div>
                      <p className="shrink-0 text-xs font-semibold text-foreground">
                        {formatCurrency(item.lineTotal)}
                      </p>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 space-y-1.5 border-t border-border pt-3 text-xs">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span>{formatCurrency(order.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Discount</span>
                    <span>−{formatCurrency(order.discountTotal)}</span>
                  </div>
                  <div className="flex justify-between pt-1 text-sm font-bold text-foreground">
                    <span>Total</span>
                    <span>{formatCurrency(order.total)}</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </article>
  );
}

export default function ManagerOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noStore, setNoStore] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 350);
  const [orderStatus, setOrderStatus] = useState<OrderStatusFilter>("all");
  const [paymentStatus, setPaymentStatus] =
    useState<PaymentStatusFilter>("all");
  const [pageState, setPageState] = useState({ page: 1, search: "" });

  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [actionState, setActionState] = useState<ActionState | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const page = pageState.search === debouncedSearch ? pageState.page : 1;
  const setPage = (nextPage: number | ((current: number) => number)) => {
    setPageState((current) => {
      const basePage = current.search === debouncedSearch ? current.page : 1;
      const resolved =
        typeof nextPage === "function" ? nextPage(basePage) : nextPage;
      return { page: resolved, search: debouncedSearch };
    });
  };

  const requestKey = JSON.stringify([
    page,
    debouncedSearch,
    orderStatus,
    paymentStatus,
    refreshKey,
  ]);
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(PAGE_LIMIT));
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    if (orderStatus !== "all") params.set("orderStatus", orderStatus);
    if (paymentStatus !== "all") params.set("paymentStatus", paymentStatus);

    apiRequest<PaginatedResult<Order>>(
      `/manager/orders?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!active) return;
        setOrders(data.items ?? []);
        setMeta(data.meta);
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
        setOrders([]);
        setMeta(null);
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
  }, [page, debouncedSearch, orderStatus, paymentStatus, refreshKey, requestKey]);

  const filtersActive =
    searchInput.trim() !== "" ||
    orderStatus !== "all" ||
    paymentStatus !== "all";

  const clearFilters = () => {
    setSearchInput("");
    setOrderStatus("all");
    setPaymentStatus("all");
    setPage(1);
  };

  const refresh = () => setRefreshKey((value) => value + 1);

  const matchesStatusFilters = (order: Order) =>
    (orderStatus === "all" || order.orderStatus === orderStatus) &&
    (paymentStatus === "all" || order.paymentStatus === paymentStatus);

  const applyStatusUpdate = async (
    order: Order,
    targetStatus: OrderStatus,
    reason?: string,
  ): Promise<boolean> => {
    setActionState({ orderId: order._id, target: targetStatus });

    try {
      const body: { orderStatus: OrderStatus; reason?: string } = {
        orderStatus: targetStatus,
      };
      if (reason && reason.trim()) {
        body.reason = reason.trim();
      }

      const data = await apiRequest<{ order: Order }>(
        `/manager/orders/${order._id}/status`,
        { method: "PATCH", body },
      );

      const updated = data.order;
      toast.success(
        `Order ${updated.orderNumber} updated to ${formatStatusLabel(updated.orderStatus)}.`,
      );

      if (matchesStatusFilters(updated)) {
        setOrders((current) =>
          current.map((item) => (item._id === updated._id ? updated : item)),
        );
      } else {
        setRefreshKey((value) => value + 1);
      }
      return true;
    } catch (updateError) {
      toast.error(getErrorMessage(updateError));
      return false;
    } finally {
      setActionState(null);
    }
  };

  const handleAdvance = (order: Order, nextStatus: OrderStatus) => {
    void applyStatusUpdate(order, nextStatus);
  };

  const cancelling =
    Boolean(cancelTarget) &&
    actionState?.orderId === cancelTarget?._id &&
    actionState?.target === "CANCELLED";

  const handleCancelConfirm = async () => {
    if (!cancelTarget || cancelling) return;
    const updated = await applyStatusUpdate(
      cancelTarget,
      "CANCELLED",
      cancelReason,
    );
    if (updated) {
      setCancelTarget(null);
      setCancelReason("");
    }
  };

  const cancelPaymentNote =
    cancelTarget?.paymentStatus === "PAID"
      ? " Because this order is marked as paid, its payment status will change to Refund pending."
      : cancelTarget &&
          (cancelTarget.paymentStatus === "UNPAID" ||
            cancelTarget.paymentStatus === "PENDING")
        ? " Its payment status will be marked as Cancelled."
        : "";

  if (loading) {
    return <OrdersSkeleton />;
  }

  if (noStore) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Operations"
          title="Manage Orders"
          description="Review and progress customer orders placed with your store."
        />
        <EmptyState
          icon={Store}
          title="No store assigned"
          description={
            error ??
            "An administrator must assign an active store before you can manage orders."
          }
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

  if (error) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Operations"
          title="Manage Orders"
          description="Review and progress customer orders placed with your store."
        />
        <ErrorState
          title="Unable to load orders"
          message={error}
          onRetry={refresh}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Operations"
        title="Orders"
        description="Review customer orders, advance their status and handle cancellations for your store."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={refresh}
            className={buttonOutlineClass}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <Panel className="p-4 sm:p-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="relative xl:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search order number, customer name or phone..."
              aria-label="Search orders"
              className={cn(inputClass, "pl-9")}
            />
          </div>

          <div>
            <label htmlFor="orders-filter-status" className="sr-only">
              Filter by order status
            </label>
            <select
              id="orders-filter-status"
              value={orderStatus}
              onChange={(event) => {
                setOrderStatus(event.target.value as OrderStatusFilter);
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="all">All order statuses</option>
              {ORDER_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="orders-filter-payment" className="sr-only">
              Filter by payment status
            </label>
            <select
              id="orders-filter-payment"
              value={paymentStatus}
              onChange={(event) => {
                setPaymentStatus(event.target.value as PaymentStatusFilter);
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="all">All payment statuses</option>
              {PAYMENT_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <p>
            {meta
              ? `${formatNumber(meta.totalItems)} order${meta.totalItems === 1 ? "" : "s"} found`
              : "No orders found"}
          </p>
          {filtersActive ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-semibold text-primary transition-colors hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3.5" aria-hidden="true" />
              Clear filters
            </button>
          ) : null}
        </div>
      </Panel>

      {orders.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={filtersActive ? "No orders match your filters" : "No orders yet"}
          description={
            filtersActive
              ? "Try a different order status, payment status or search term."
              : "When customers place orders with your store, they will appear here for review and fulfillment."
          }
          action={
            filtersActive ? (
              <Button
                type="button"
                variant="outline"
                onClick={clearFilters}
                className={buttonOutlineClass}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="space-y-3">
            {orders.map((order) => (
              <OrderCard
                key={order._id}
                order={order}
                expanded={expandedOrderId === order._id}
                onToggle={() =>
                  setExpandedOrderId((current) =>
                    current === order._id ? null : order._id,
                  )
                }
                actionState={actionState}
                onAdvance={handleAdvance}
                onCancel={(target) => {
                  setCancelReason("");
                  setCancelTarget(target);
                }}
              />
            ))}
          </div>
          {meta ? <Pagination meta={meta} onPageChange={setPage} /> : null}
        </>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel this order?"
        description={
          cancelTarget
            ? `Order ${cancelTarget.orderNumber} will be cancelled and its reserved stock will be restored to inventory. This action cannot be undone.${cancelPaymentNote}`
            : ""
        }
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        destructive
        loading={cancelling}
        onConfirm={() => {
          void handleCancelConfirm();
        }}
        onCancel={() => {
          if (!cancelling) {
            setCancelTarget(null);
            setCancelReason("");
          }
        }}
      >
        <Field
          label="Cancellation reason (optional)"
          htmlFor="order-cancel-reason"
          hint={`${cancelReason.length}/300 characters`}
        >
          <textarea
            id="order-cancel-reason"
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            className={`${textareaClass} min-h-20`}
            placeholder="e.g. Item unavailable or customer requested cancellation"
            maxLength={300}
            disabled={cancelling}
          />
        </Field>
      </ConfirmDialog>
    </div>
  );
}
