"use client";

import {
  useEffect,
  useState,
  type FormEvent,
} from "react";
import {
  Loader2,
  MessageSquareText,
  Pencil,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  buttonOutlineClass,
  buttonPrimaryClass,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Pagination,
  Skeleton,
  textareaClass,
} from "@/components/manager/manager-ui";
import { StarRating } from "@/components/reviews/star-rating";
import { Button } from "@/components/ui/button";
import {
  ApiError,
  apiRequest,
  getErrorMessage,
  getFieldErrors,
} from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type {
  MyProductReviewResult,
  OwnProductReview,
  ProductReviewListResult,
  ReviewStatus,
  ReviewSummary,
} from "@/lib/review-types";
import { cn } from "@/lib/utils";

const OWN_STATUS_META: Record<
  ReviewStatus,
  {
    label: string;
    tone: "amber" | "green" | "red";
    description: string;
  }
> = {
  PENDING: {
    label: "Pending moderation",
    tone: "amber",
    description:
      "Your review is awaiting moderator approval and is not public yet.",
  },
  APPROVED: {
    label: "Published",
    tone: "green",
    description: "Your review is live and visible to other shoppers.",
  },
  REJECTED: {
    label: "Not approved",
    tone: "red",
    description:
      "A moderator did not approve your review. You can edit it and resubmit for moderation.",
  },
};

function getInitials(name: string): string {
  const source = name.trim() || "G";
  return (
    source
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "G"
  );
}

function StarRatingInput({
  value,
  onChange,
  disabled = false,
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const activeValue = hovered ?? value;

  return (
    <div
      role="group"
      aria-label="Select a star rating"
      className="flex flex-wrap items-center gap-1"
      onMouseLeave={() => setHovered(null)}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= activeValue;
        return (
          <button
            key={star}
            type="button"
            aria-pressed={value === star}
            aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
            disabled={disabled}
            onClick={() => onChange(star)}
            onMouseEnter={() => setHovered(star)}
            onFocus={() => setHovered(star)}
            onBlur={() => setHovered(null)}
            className="rounded-md p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Star
              className={cn(
                "size-7 transition-transform duration-150",
                filled
                  ? "scale-105 fill-amber-500 text-amber-500"
                  : "fill-current text-muted-foreground/30",
              )}
              aria-hidden="true"
            />
          </button>
        );
      })}
      <span className="ml-2 text-xs font-medium text-muted-foreground">
        {activeValue > 0 ? `${activeValue} / 5` : "Select a rating"}
      </span>
    </div>
  );
}

export function ProductReviews({
  productId,
  onSummaryChange,
}: {
  productId: string;
  onSummaryChange?: (summary: ReviewSummary) => void;
}) {
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<ProductReviewListResult | null>(null);
  const [page, setPage] = useState(1);
  const [reloadTick, setReloadTick] = useState(0);

  const [meData, setMeData] = useState<MyProductReviewResult | null>(null);
  const [meLoading, setMeLoading] = useState(true);

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    apiRequest<ProductReviewListResult>(
      `/products/${productId}/reviews?page=${page}&limit=5`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!active) return;
        setReviews(data);
        setListError(null);
        onSummaryChange?.(data.summary);
        if (data.meta.totalPages > 0 && page > data.meta.totalPages) {
          setListLoading(true);
          setPage(data.meta.totalPages);
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        if (!active) return;
        setListError(getErrorMessage(error));
      })
      .finally(() => {
        if (active) setListLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [productId, page, reloadTick, onSummaryChange]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    apiRequest<MyProductReviewResult>(
      `/products/${productId}/reviews/me`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!active) return;
        setMeData(data);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        if (!active) return;
        setMeData({
          review: null,
          eligibility: { hasPurchased: false, canReview: false },
        });
      })
      .finally(() => {
        if (active) setMeLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [productId, reloadTick]);

  const ownReview = meData?.review ?? null;
  const eligibility = meData?.eligibility ?? null;
  const summary = reviews?.summary ?? null;
  const averageRating = summary?.averageRating ?? 0;
  const totalReviews = summary?.totalReviews ?? 0;
  const canWriteReview = !ownReview && Boolean(eligibility?.canReview);
  const showForm = canWriteReview || (Boolean(ownReview) && editing);
  const statusMeta = ownReview ? OWN_STATUS_META[ownReview.status] : null;

  const handlePageChange = (nextPage: number) => {
    setListLoading(true);
    setListError(null);
    setPage(nextPage);
  };

  const handleRetryReviews = () => {
    setListLoading(true);
    setListError(null);
    setReloadTick((tick) => tick + 1);
  };

  const resetForm = () => {
    setRating(0);
    setComment("");
    setRatingError(null);
    setCommentError(null);
    setFormError(null);
  };

  const handleStartEdit = () => {
    if (!ownReview) return;
    setRating(ownReview.rating);
    setComment(ownReview.comment);
    setRatingError(null);
    setCommentError(null);
    setFormError(null);
    setEditing(true);
  };

  const handleCancelEdit = () => {
    setEditing(false);
    resetForm();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const trimmedComment = comment.trim();
    const nextRatingError =
      Number.isInteger(rating) && rating >= 1 && rating <= 5
        ? null
        : "Please select a rating from 1 to 5 stars.";
    const nextCommentError =
      trimmedComment.length < 3
        ? "Please write at least 3 characters."
        : trimmedComment.length > 1000
          ? "Review must be at most 1000 characters."
          : null;

    setRatingError(nextRatingError);
    setCommentError(nextCommentError);
    setFormError(null);

    if (nextRatingError || nextCommentError) return;

    setSubmitting(true);
    try {
      const data = await apiRequest<{ review: OwnProductReview }>(
        editing ? `/products/${productId}/reviews/me` : `/products/${productId}/reviews`,
        {
          method: editing ? "PATCH" : "POST",
          body: { rating, comment: trimmedComment },
        },
      );

      setMeData((prev) =>
        prev
          ? {
              ...prev,
              review: data.review,
              eligibility: { ...prev.eligibility, canReview: false },
            }
          : {
              review: data.review,
              eligibility: { hasPurchased: true, canReview: false },
            },
      );

      toast.success(
        editing
          ? "Review updated and is awaiting moderation."
          : "Review submitted and is awaiting moderation.",
      );
      setEditing(false);
      resetForm();
      setListLoading(true);
      setListError(null);
      setReloadTick((tick) => tick + 1);
    } catch (error) {
      if (error instanceof ApiError && error.errorCode === "REVIEW_ALREADY_EXISTS") {
        setReloadTick((tick) => tick + 1);
      }
      const fieldErrors = getFieldErrors(error);
      if (fieldErrors.rating) setRatingError(fieldErrors.rating);
      if (fieldErrors.comment) setCommentError(fieldErrors.comment);
      setFormError(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!ownReview || deleting) return;
    setDeleting(true);
    try {
      await apiRequest<{ message: string }>(
        `/products/${productId}/reviews/me`,
        { method: "DELETE" },
      );

      setMeData((prev) =>
        prev
          ? {
              ...prev,
              review: null,
              eligibility: {
                ...prev.eligibility,
                canReview: prev.eligibility.hasPurchased,
              },
            }
          : prev,
      );
      setDeleteOpen(false);
      setEditing(false);
      resetForm();
      toast.success("Review deleted.");
      setListLoading(true);
      setListError(null);
      if (page > 1 && reviews?.items.length === 1) {
        setPage(page - 1);
      }
      setReloadTick((tick) => tick + 1);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section
      id="reviews"
      aria-labelledby="reviews-heading"
      className="mt-10 scroll-mt-24"
    >
      <div className="mb-5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-[11px] font-semibold tracking-[0.12em] text-primary uppercase">
          <MessageSquareText className="size-3.5" aria-hidden="true" />
          Customer Feedback
        </span>
        <h2
          id="reviews-heading"
          className="mt-2.5 font-heading text-2xl font-bold tracking-[-0.02em] text-foreground sm:text-3xl"
        >
          Ratings &amp; Reviews
        </h2>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="space-y-5">
          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs">
            {listLoading && !reviews ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-24" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            ) : (
              <div className="flex items-center gap-4">
                <div className="shrink-0 text-center">
                  <p className="text-4xl font-bold tracking-tight text-foreground tabular-nums">
                    {totalReviews > 0 ? averageRating.toFixed(1) : "—"}
                  </p>
                  <StarRating
                    value={averageRating}
                    size="md"
                    className="mt-1.5"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    {totalReviews === 0
                      ? "No reviews yet"
                      : `${totalReviews} ${totalReviews === 1 ? "review" : "reviews"}`}
                  </p>
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  {([5, 4, 3, 2, 1] as const).map((star) => {
                    const count = summary?.distribution[star] ?? 0;
                    const percent =
                      totalReviews > 0
                        ? Math.round((count / totalReviews) * 100)
                        : 0;
                    return (
                      <div
                        key={star}
                        className="flex items-center gap-2 text-xs"
                      >
                        <span className="flex w-6 shrink-0 items-center gap-0.5 text-muted-foreground tabular-nums">
                          {star}
                          <Star
                            className="size-2.5 fill-amber-500 text-amber-500"
                            aria-hidden="true"
                          />
                        </span>
                        <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                          <span
                            className="block h-full rounded-full bg-amber-500"
                            style={{ width: `${percent}%` }}
                          />
                        </span>
                        <span className="w-5 shrink-0 text-right text-muted-foreground tabular-nums">
                          {count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs">
            {meLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : showForm ? (
              <form onSubmit={handleSubmit} noValidate>
                <h3 className="text-base font-semibold text-foreground">
                  {editing ? "Edit your review" : "Write a review"}
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {editing
                    ? "Updated reviews are sent back to moderation before being published."
                    : "Share your experience with this product. Reviews are published after moderation."}
                </p>

                {formError ? (
                  <p
                    role="alert"
                    className="mt-3 rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-xs font-medium text-destructive"
                  >
                    {formError}
                  </p>
                ) : null}

                <div className="mt-4 space-y-1.5">
                  <span className="block text-sm font-medium text-foreground">
                    Your rating{" "}
                    <span className="text-destructive" aria-hidden="true">
                      *
                    </span>
                  </span>
                  <StarRatingInput
                    value={rating}
                    onChange={(value) => {
                      setRating(value);
                      if (ratingError) setRatingError(null);
                    }}
                    disabled={submitting}
                  />
                  {ratingError ? (
                    <p
                      role="alert"
                      className="text-xs font-medium text-destructive"
                    >
                      {ratingError}
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 space-y-1.5">
                  <label
                    htmlFor="review-comment"
                    className="block text-sm font-medium text-foreground"
                  >
                    Your review{" "}
                    <span className="text-destructive" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <textarea
                    id="review-comment"
                    value={comment}
                    onChange={(event) => {
                      setComment(event.target.value);
                      if (commentError) setCommentError(null);
                    }}
                    rows={4}
                    maxLength={1000}
                    placeholder="What did you like or dislike about this product?"
                    disabled={submitting}
                    aria-invalid={Boolean(commentError)}
                    className={textareaClass}
                  />
                  <div className="flex items-start justify-between gap-2">
                    {commentError ? (
                      <p
                        role="alert"
                        className="text-xs font-medium text-destructive"
                      >
                        {commentError}
                      </p>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Minimum 3 characters.
                      </span>
                    )}
                    <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                      {comment.length}/1000
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button
                    type="submit"
                    disabled={submitting}
                    className={buttonPrimaryClass}
                  >
                    {submitting ? (
                      <Loader2
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Star className="size-4" aria-hidden="true" />
                    )}
                    {submitting
                      ? "Submitting..."
                      : editing
                        ? "Update review"
                        : "Submit review"}
                  </Button>
                  {editing ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleCancelEdit}
                      disabled={submitting}
                      className={buttonOutlineClass}
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
              </form>
            ) : ownReview ? (
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-foreground">
                      Your review
                    </h3>
                    {statusMeta ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                        <span className="text-xs text-muted-foreground">
                          {formatDateTime(ownReview.updatedAt)}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>

                <StarRating
                  value={ownReview.rating}
                  size="sm"
                  className="mt-3"
                />
                <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-foreground/85">
                  {ownReview.comment}
                </p>

                {statusMeta ? (
                  <p className="mt-3 rounded-lg border border-border/70 bg-surface px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                    {statusMeta.description}
                  </p>
                ) : null}

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {eligibility?.hasPurchased ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleStartEdit}
                      disabled={deleting}
                      className={buttonOutlineClass}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                      Edit review
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDeleteOpen(true)}
                    disabled={deleting}
                    className={cn(
                      buttonOutlineClass,
                      "border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive",
                    )}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    Delete
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  Share your experience
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Only customers who have purchased this product in a paid
                  order can leave a review. One review is allowed per customer
                  per product.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-border/80 bg-card p-4 shadow-xs sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-foreground">
              Customer Reviews
            </h3>
            {summary ? (
              <span className="text-xs font-medium text-muted-foreground">
                {totalReviews} {totalReviews === 1 ? "review" : "reviews"}
              </span>
            ) : null}
          </div>

          {listLoading && !reviews ? (
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="rounded-xl border border-border/70 p-4"
                >
                  <div className="flex items-center gap-3">
                    <Skeleton className="size-9 rounded-full" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-3.5 w-28" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                  <Skeleton className="mt-3 h-3.5 w-full" />
                  <Skeleton className="mt-2 h-3.5 w-3/4" />
                </div>
              ))}
            </div>
          ) : listError ? (
            <ErrorState
              title="Unable to load reviews"
              message={listError}
              onRetry={handleRetryReviews}
            />
          ) : !reviews || reviews.items.length === 0 ? (
            <EmptyState
              icon={MessageSquareText}
              title="No reviews yet"
              description="Be the first eligible customer to share feedback about this product after a paid purchase."
              className="py-10"
            />
          ) : (
            <>
              <div
                className={cn(
                  "space-y-4 transition-opacity",
                  listLoading && "opacity-60",
                )}
              >
                {reviews.items.map((review) => (
                  <article
                    key={review.id}
                    className="rounded-xl border border-border/70 bg-surface/50 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">
                          {getInitials(review.customer.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {review.customer.name}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <StarRating value={review.rating} size="xs" />
                            <span className="text-[11px] text-muted-foreground">
                              {formatDateTime(review.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>
                      <span className="hidden shrink-0 items-center rounded-full border border-tone-emerald-border bg-tone-emerald-bg px-2 py-0.5 text-[10px] font-semibold text-tone-emerald-text sm:inline-flex">
                        Verified purchase
                      </span>
                    </div>
                    <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-foreground/85">
                      {review.comment}
                    </p>
                  </article>
                ))}
              </div>
              {reviews.meta ? (
                <Pagination
                  meta={reviews.meta}
                  onPageChange={handlePageChange}
                  disabled={listLoading}
                />
              ) : null}
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete your review?"
        description="This will permanently remove your rating and review from this product. You can submit a new review later if you still have a paid order for this product."
        confirmLabel="Delete review"
        destructive
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (!deleting) setDeleteOpen(false);
        }}
      />
    </section>
  );
}
