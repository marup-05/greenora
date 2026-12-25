"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  MessageSquareText,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  Badge,
  buttonOutlineClass,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  inputClass,
  PageHeader,
  Pagination,
  Panel,
  selectClass,
  Skeleton,
} from "@/components/manager/manager-ui";
import { StarRating } from "@/components/reviews/star-rating";
import { Button } from "@/components/ui/button";
import type { PaginatedResult } from "@/lib/admin-types";
import { ApiError, apiRequest, getErrorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { AdminReviewItem, ReviewStatus } from "@/lib/review-types";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";

type StatusFilter = "ALL" | ReviewStatus;
type RatingFilter = "ALL" | "1" | "2" | "3" | "4" | "5";

const STATUS_FILTER_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "ALL", label: "All statuses" },
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

const RATING_FILTER_OPTIONS: Array<{ value: RatingFilter; label: string }> = [
  { value: "ALL", label: "All ratings" },
  { value: "5", label: "5 stars" },
  { value: "4", label: "4 stars" },
  { value: "3", label: "3 stars" },
  { value: "2", label: "2 stars" },
  { value: "1", label: "1 star" },
];

const STATUS_BADGE_TONE: Record<ReviewStatus, "amber" | "green" | "red"> = {
  PENDING: "amber",
  APPROVED: "green",
  REJECTED: "red",
};

const STATUS_LABEL: Record<ReviewStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

function ReviewsSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 5 }).map((_, index) => (
        <Skeleton key={index} className="h-24 w-full rounded-xl" />
      ))}
    </div>
  );
}

export default function AdminReviewsPage() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>("ALL");

  const [data, setData] = useState<PaginatedResult<AdminReviewItem> | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminReviewItem | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  const buildParams = useCallback(
    (
      currentPage: number,
      search: string,
      status: StatusFilter,
      rating: RatingFilter,
    ) => {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: "8",
      });
      if (search) params.set("search", search);
      if (status !== "ALL") params.set("status", status);
      if (rating !== "ALL") params.set("rating", rating);
      return params;
    },
    [],
  );

  useEffect(() => {
    let active = true;

    const params = buildParams(page, debouncedSearch, statusFilter, ratingFilter);
    apiRequest<PaginatedResult<AdminReviewItem>>(
      `/admin/reviews?${params.toString()}`,
    )
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
        if (result.meta.totalPages > 0 && page > result.meta.totalPages) {
          setLoading(true);
          setPage(result.meta.totalPages);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setRefreshing(false);
      });

    return () => {
      active = false;
    };
  }, [page, debouncedSearch, statusFilter, ratingFilter, reloadTick, buildParams]);

  const handleRefresh = () => {
    setRefreshing(true);
    setReloadTick((tick) => tick + 1);
  };

  const handleUpdateStatus = async (
    review: AdminReviewItem,
    status: "APPROVED" | "REJECTED",
  ) => {
    setUpdatingId(review.id);
    try {
      await apiRequest<{ review: AdminReviewItem }>(
        `/admin/reviews/${review.id}/status`,
        {
          method: "PATCH",
          body: { status, expectedUpdatedAt: review.updatedAt },
        },
      );

      toast.success(
        status === "APPROVED"
          ? "Review approved and published."
          : "Review rejected and hidden from the product page.",
      );
      setRefreshing(true);
      setReloadTick((tick) => tick + 1);
    } catch (err) {
      toast.error(getErrorMessage(err));
      if (err instanceof ApiError && err.errorCode === "REVIEW_MODIFIED") {
        setReloadTick((tick) => tick + 1);
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await apiRequest<{ message: string }>(
        `/admin/reviews/${deleteTarget.id}`,
        { method: "DELETE" },
      );
      toast.success("Review deleted.");
      setDeleteTarget(null);
      handleRefresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Community"
        title="Review Moderation"
        description="Approve, reject, or remove customer product reviews. Only approved reviews are published and counted toward product ratings."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={handleRefresh}
            disabled={loading || refreshing}
            className={buttonOutlineClass}
          >
            <RefreshCw
              className={cn("size-4", (refreshing || loading) && "animate-spin")}
              aria-hidden="true"
            />
            Refresh
          </Button>
        }
      />

      <Panel>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_160px]">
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
              placeholder="Search product, customer, or review text..."
              aria-label="Search reviews"
              className={cn(inputClass, "pl-10")}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as StatusFilter);
              setPage(1);
            }}
            aria-label="Filter by review status"
            className={selectClass}
          >
            {STATUS_FILTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={ratingFilter}
            onChange={(event) => {
              setRatingFilter(event.target.value as RatingFilter);
              setPage(1);
            }}
            aria-label="Filter by rating"
            className={selectClass}
          >
            {RATING_FILTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-5">
          {loading ? (
            <ReviewsSkeleton />
          ) : error ? (
            <ErrorState
              message={error}
              onRetry={() => {
                setLoading(true);
                setError(null);
                setReloadTick((tick) => tick + 1);
              }}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={MessageSquareText}
              title="No reviews found"
              description={
                debouncedSearch ||
                statusFilter !== "ALL" ||
                ratingFilter !== "ALL"
                  ? "No product reviews match your current search or filters."
                  : "Customer reviews will appear here once verified buyers submit them."
              }
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <th className="pb-3 pr-4">Product</th>
                      <th className="pb-3 pr-4">Customer</th>
                      <th className="pb-3 pr-4">Rating</th>
                      <th className="pb-3 pr-4">Review</th>
                      <th className="pb-3 pr-4">Status</th>
                      <th className="pb-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {items.map((review) => (
                      <tr
                        key={review.id}
                        className="align-top transition-colors hover:bg-surface/60"
                      >
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface">
                              {review.product?.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={review.product.imageUrl}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="size-full object-cover"
                                />
                              ) : (
                                <MessageSquareText
                                  className="size-4 text-muted-foreground"
                                  aria-hidden="true"
                                />
                              )}
                            </span>
                            <p className="line-clamp-2 max-w-[180px] font-medium text-foreground">
                              {review.product?.name ?? "Deleted product"}
                            </p>
                          </div>
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="max-w-[160px] truncate font-medium text-foreground">
                            {review.customer.name ?? "Customer"}
                          </p>
                          <p className="max-w-[160px] truncate text-xs text-muted-foreground">
                            {review.customer.email ?? "—"}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <StarRating value={review.rating} size="sm" />
                          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                            {review.rating}/5
                          </p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="line-clamp-3 max-w-[260px] whitespace-pre-line break-words text-sm text-foreground/85">
                            {review.comment}
                          </p>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {formatDateTime(review.createdAt)}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge tone={STATUS_BADGE_TONE[review.status]}>
                            {STATUS_LABEL[review.status]}
                          </Badge>
                          {review.moderatedAt ? (
                            <p className="mt-1 text-[11px] text-muted-foreground whitespace-nowrap">
                              {formatDateTime(review.moderatedAt)}
                            </p>
                          ) : null}
                        </td>
                        <td className="py-3.5">
                          <div className="flex justify-end gap-1.5">
                            {review.status !== "APPROVED" ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={updatingId === review.id}
                                onClick={() =>
                                  void handleUpdateStatus(review, "APPROVED")
                                }
                                className="h-8 gap-1.5 rounded-lg border-primary/30 px-2.5 text-xs font-semibold text-primary hover:bg-primary-soft hover:text-primary"
                              >
                                <CheckCircle2
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                Approve
                              </Button>
                            ) : null}
                            {review.status !== "REJECTED" ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={updatingId === review.id}
                                onClick={() =>
                                  void handleUpdateStatus(review, "REJECTED")
                                }
                                className="h-8 gap-1.5 rounded-lg border-destructive/30 px-2.5 text-xs font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive"
                              >
                                <XCircle
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                Reject
                              </Button>
                            ) : null}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={updatingId === review.id}
                              onClick={() => setDeleteTarget(review)}
                              aria-label={`Delete review by ${review.customer.name ?? "customer"}`}
                              className="h-8 gap-1.5 rounded-lg border-border px-2.5 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 lg:hidden">
                {items.map((review) => (
                  <article
                    key={review.id}
                    className="rounded-xl border border-border bg-surface/40 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="line-clamp-2 font-semibold text-foreground">
                          {review.product?.name ?? "Deleted product"}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {review.customer.name ?? "Customer"}
                          {review.customer.email
                            ? ` · ${review.customer.email}`
                            : ""}
                        </p>
                      </div>
                      <Badge tone={STATUS_BADGE_TONE[review.status]}>
                        {STATUS_LABEL[review.status]}
                      </Badge>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <StarRating value={review.rating} size="sm" />
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {review.rating}/5
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {formatDateTime(review.createdAt)}
                      </span>
                    </div>

                    <p className="mt-2.5 whitespace-pre-line break-words rounded-lg border border-border/70 bg-card px-3 py-2.5 text-sm text-foreground/85">
                      {review.comment}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2 border-t border-border/70 pt-3">
                      {review.status !== "APPROVED" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={updatingId === review.id}
                          onClick={() =>
                            void handleUpdateStatus(review, "APPROVED")
                          }
                          className="h-8 gap-1.5 rounded-lg border-primary/30 px-3 text-xs font-semibold text-primary hover:bg-primary-soft hover:text-primary"
                        >
                          <CheckCircle2
                            className="size-3.5"
                            aria-hidden="true"
                          />
                          Approve
                        </Button>
                      ) : null}
                      {review.status !== "REJECTED" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={updatingId === review.id}
                          onClick={() =>
                            void handleUpdateStatus(review, "REJECTED")
                          }
                          className="h-8 gap-1.5 rounded-lg border-destructive/30 px-3 text-xs font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          <XCircle className="size-3.5" aria-hidden="true" />
                          Reject
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={updatingId === review.id}
                        onClick={() => setDeleteTarget(review)}
                        className="h-8 gap-1.5 rounded-lg border-border px-3 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Delete
                      </Button>
                    </div>
                  </article>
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete review?"
        description={
          deleteTarget
            ? `The review by ${deleteTarget.customer.name ?? deleteTarget.customer.email ?? "this customer"} for "${deleteTarget.product?.name ?? "this product"}" will be permanently removed and its rating will no longer count toward the product average.`
            : ""
        }
        confirmLabel="Delete review"
        destructive
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
