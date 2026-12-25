"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ImageOff,
  Loader2,
  MapPin,
  Minus,
  Package,
  Plus,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  Store as StoreIcon,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/components/cart/cart-provider";
import {
  ProductCard,
  ProductCardSkeleton,
} from "@/components/shop/product-card";
import { ProductReviews } from "@/components/reviews/product-reviews";
import { StarRating } from "@/components/reviews/star-rating";
import { WishlistButton } from "@/components/wishlist/wishlist-button";
import { ApiError, apiRequest, getErrorMessage } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { formatCurrency } from "@/lib/format";
import type { PaginatedResult, Product } from "@/lib/manager-types";
import type { ReviewSummary } from "@/lib/review-types";
import { cn } from "@/lib/utils";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function formatDiscount(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

export function ProductDetails({ productId }: { productId: string }) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const { addItem, getItemQuantity } = useCart();

  const [product, setProduct] = useState<Product | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [selectedQty, setSelectedQty] = useState(1);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [relatedLoadedKey, setRelatedLoadedKey] = useState<string | null>(null);
  const [reviewSummary, setReviewSummary] = useState<{
    averageRating: number;
    totalReviews: number;
  } | null>(null);

  const handleReviewSummaryChange = useCallback((summary: ReviewSummary) => {
    setReviewSummary({
      averageRating: summary.averageRating,
      totalReviews: summary.totalReviews,
    });
  }, []);

  const currentProductId = product?._id ?? null;
  const relatedCategoryId =
    typeof product?.categoryId === "string"
      ? product.categoryId
      : product?.categoryId && typeof product.categoryId === "object"
        ? (product.categoryId._id ?? null)
        : null;
  const relatedKey =
    currentProductId && relatedCategoryId
      ? `${currentProductId}:${relatedCategoryId}`
      : null;
  const relatedLoading =
    Boolean(relatedKey) && relatedLoadedKey !== relatedKey;
  const showRelated = relatedLoading || relatedProducts.length > 0;

  const inCartQuantity = product ? getItemQuantity(product._id) : 0;
  const remainingStock = product
    ? Math.max(0, product.stock - inCartQuantity)
    : 0;
  const clampedQty =
    remainingStock > 0 ? Math.min(Math.max(1, selectedQty), remainingStock) : 1;

  const displayAverageRating =
    reviewSummary?.averageRating ?? product?.averageRating ?? 0;
  const displayReviewCount =
    reviewSummary?.totalReviews ?? product?.reviewCount ?? 0;

  const requestKey = `${productId}:${reloadToken}`;
  const loading = loadedKey !== requestKey;

  // Redirect unauthenticated visitors to login with the current product URL as return target.
  useEffect(() => {
    if (sessionPending) return;
    if (!session?.user) {
      const returnPath = `/products/${productId}`;
      router.replace(`/login?redirect=${encodeURIComponent(returnPath)}`);
    }
  }, [session, sessionPending, productId, router]);

  useEffect(() => {
    if (sessionPending || !session?.user) return;

    const controller = new AbortController();
    let active = true;

    apiRequest<{ product: Product }>(`/products/${productId}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!active) return;
        setProduct(data.product);
        setReviewSummary({
          averageRating: data.product.averageRating ?? 0,
          totalReviews: data.product.reviewCount ?? 0,
        });
        setError(null);
        setNotFound(false);
        setImageFailed(false);
      })
      .catch((requestError: unknown) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          return;
        }
        if (!active) return;
        if (requestError instanceof ApiError && requestError.status === 401) {
          const returnPath = `/products/${productId}`;
          router.replace(`/login?redirect=${encodeURIComponent(returnPath)}`);
          return;
        }
        if (requestError instanceof ApiError && requestError.status === 404) {
          setNotFound(true);
          setError(null);
          return;
        }
        setNotFound(false);
        setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [productId, requestKey, session, sessionPending, router]);

  // Load related products from the same category for the current product.
  useEffect(() => {
    if (!currentProductId || !relatedCategoryId) return;

    const controller = new AbortController();
    let active = true;
    const expectedKey = `${currentProductId}:${relatedCategoryId}`;

    apiRequest<PaginatedResult<Product>>(
      `/products?categoryId=${encodeURIComponent(relatedCategoryId)}&limit=5&sort=newest`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!active) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        setRelatedProducts(
          items
            .filter((item) => item._id !== currentProductId)
            .slice(0, 4),
        );
        setRelatedLoadedKey(expectedKey);
      })
      .catch((requestError: unknown) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          return;
        }
        if (!active) return;
        setRelatedProducts([]);
        setRelatedLoadedKey(expectedKey);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [currentProductId, relatedCategoryId]);

  if (sessionPending || !session?.user) {
    return (
      <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-surface px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">
            {sessionPending
              ? "Checking your session..."
              : "Redirecting to login..."}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-surface">
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <Link
          href="/shop"
          className="mb-6 inline-flex items-center gap-2 rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Shop
        </Link>

        {loading ? (
          <div
            className="grid gap-6 rounded-3xl border border-border bg-card p-5 shadow-xs lg:grid-cols-2 lg:p-8"
            aria-busy="true"
            aria-label="Loading product details"
          >
            <div className="aspect-[4/3] w-full animate-pulse rounded-2xl bg-muted" />
            <div className="space-y-4">
              <div className="h-6 w-28 animate-pulse rounded-full bg-muted" />
              <div className="h-9 w-3/4 animate-pulse rounded bg-muted" />
              <div className="h-8 w-40 animate-pulse rounded bg-muted" />
              <div className="h-24 w-full animate-pulse rounded-xl bg-muted" />
              <div className="h-16 w-full animate-pulse rounded-xl bg-muted" />
            </div>
          </div>
        ) : notFound ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-6 py-16 text-center shadow-xs">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <Package className="size-6" aria-hidden="true" />
            </span>
            <h1 className="mt-4 text-xl font-semibold text-foreground">
              Product not found
            </h1>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              This product may have been removed or is currently unavailable.
            </p>
            <Link
              href="/shop"
              className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Browse Shop
            </Link>
          </div>
        ) : error || !product ? (
          <div
            role="alert"
            className="flex flex-col items-center justify-center rounded-2xl border border-destructive/25 bg-card px-6 py-16 text-center shadow-xs"
          >
            <span className="flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
              <AlertCircle className="size-6" aria-hidden="true" />
            </span>
            <h1 className="mt-4 text-xl font-semibold text-foreground">
              Unable to load product
            </h1>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {error ?? "Please try again."}
            </p>
            <Button
              type="button"
              onClick={() => setReloadToken((token) => token + 1)}
              className="mt-5 gap-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Try again
            </Button>
          </div>
        ) : (
          <motion.article
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: EASE }}
            className="grid gap-8 rounded-3xl border border-border/80 bg-card p-5 shadow-xs sm:p-7 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-12 lg:p-10"
          >
            {/* Image */}
            <motion.div
              initial={
                prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }
              }
              animate={
                prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }
              }
              transition={{ duration: 0.38, delay: 0.05, ease: EASE }}
              className="relative aspect-[4/3] w-full self-start overflow-hidden rounded-2xl border border-border/80 bg-surface"
            >
              {product.imageUrl && !imageFailed ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="size-full object-cover transition-transform duration-500 ease-out hover:scale-[1.02]"
                />
              ) : (
                <div className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground">
                  <ImageOff className="size-10 opacity-60" aria-hidden="true" />
                  <span className="text-sm">Image unavailable</span>
                </div>
              )}

              {product.discountPercent > 0 ? (
                <span className="absolute top-4 left-4 inline-flex items-center rounded-full bg-destructive px-3 py-1 text-xs font-semibold tracking-wide text-destructive-foreground shadow-sm">
                  -{formatDiscount(product.discountPercent)} OFF
                </span>
              ) : null}
            </motion.div>

            {/* Info */}
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: 0.1, ease: EASE }}
              className="flex flex-col"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex rounded-md bg-primary-soft px-2.5 py-1 text-[11px] font-semibold tracking-wide text-primary">
                  {product.category?.name ?? "Uncategorized"}
                </span>
                <span
                  className={cn(
                    "inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                    product.stock <= 0
                      ? "border-destructive/20 bg-destructive/10 text-destructive"
                      : product.stock <= product.lowStockThreshold
                        ? "border-tone-amber-border bg-tone-amber-bg text-tone-amber-text"
                        : "border-tone-emerald-border bg-tone-emerald-bg text-tone-emerald-text",
                  )}
                >
                  {product.stock <= 0
                    ? "Out of stock"
                    : product.stock <= product.lowStockThreshold
                      ? `Low stock (${product.stock} left)`
                      : `In stock (${product.stock} available)`}
                </span>
              </div>

              <h1 className="mt-3.5 font-heading text-2xl font-bold leading-tight tracking-[-0.02em] text-foreground sm:text-3xl">
                {product.name}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <StarRating value={displayAverageRating} size="sm" />
                {displayReviewCount > 0 ? (
                  <>
                    <span className="text-sm font-semibold text-foreground tabular-nums">
                      {displayAverageRating.toFixed(1)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      ({displayReviewCount}{" "}
                      {displayReviewCount === 1 ? "review" : "reviews"})
                    </span>
                    <a
                      href="#reviews"
                      className="rounded text-xs font-semibold text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      See reviews
                    </a>
                  </>
                ) : (
                  <span className="text-xs font-medium text-muted-foreground">
                    No reviews yet
                  </span>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-baseline gap-2.5 border-b border-border/70 pb-5">
                <span className="text-3xl font-bold tracking-tight text-primary tabular-nums">
                  {formatCurrency(
                    product.discountPercent > 0
                      ? product.effectivePrice
                      : product.price,
                  )}
                </span>
                {product.discountPercent > 0 ? (
                  <span className="text-base font-medium text-muted-foreground line-through tabular-nums">
                    {formatCurrency(product.price)}
                  </span>
                ) : null}
                <span className="text-sm font-medium text-muted-foreground">
                  / {product.unit}
                </span>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <div
                  className="inline-flex h-9.5 items-center rounded-lg border border-border bg-surface p-0.5"
                  role="group"
                  aria-label="Select quantity"
                >
                  <motion.button
                    type="button"
                    whileTap={
                      prefersReducedMotion ||
                      remainingStock <= 0 ||
                      clampedQty <= 1
                        ? undefined
                        : { scale: 0.9 }
                    }
                    onClick={() =>
                      setSelectedQty((prev) => Math.max(1, prev - 1))
                    }
                    disabled={remainingStock <= 0 || clampedQty <= 1}
                    aria-label="Decrease quantity"
                    className="inline-flex size-8 items-center justify-center rounded-md text-foreground transition-colors hover:bg-card hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Minus className="size-3.5" aria-hidden="true" />
                  </motion.button>

                  <span
                    className="min-w-9 text-center text-sm font-semibold text-foreground tabular-nums"
                    aria-live="polite"
                  >
                    {clampedQty}
                  </span>

                  <motion.button
                    type="button"
                    whileTap={
                      prefersReducedMotion ||
                      remainingStock <= 0 ||
                      clampedQty >= remainingStock
                        ? undefined
                        : { scale: 0.9 }
                    }
                    onClick={() =>
                      setSelectedQty((prev) =>
                        Math.min(Math.max(1, remainingStock), prev + 1),
                      )
                    }
                    disabled={
                      remainingStock <= 0 || clampedQty >= remainingStock
                    }
                    aria-label="Increase quantity"
                    className="inline-flex size-8 items-center justify-center rounded-md text-foreground transition-colors hover:bg-card hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                  </motion.button>
                </div>

                <motion.div
                  whileHover={
                    prefersReducedMotion ||
                    product.stock <= 0 ||
                    remainingStock <= 0
                      ? undefined
                      : { scale: 1.02 }
                  }
                  whileTap={
                    prefersReducedMotion ||
                    product.stock <= 0 ||
                    remainingStock <= 0
                      ? undefined
                      : { scale: 0.97 }
                  }
                  transition={{ duration: 0.14 }}
                >
                  <Button
                    type="button"
                    disabled={product.stock <= 0 || remainingStock <= 0}
                    onClick={() => {
                      const added = addItem(product, clampedQty);
                      if (added) {
                        setSelectedQty(1);
                      }
                    }}
                    className="h-9.5 gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover disabled:opacity-55"
                  >
                    <ShoppingCart className="size-4" aria-hidden="true" />
                    {product.stock <= 0
                      ? "Out of stock"
                      : remainingStock <= 0
                        ? "Max stock in cart"
                        : "Add to Cart"}
                  </Button>
                </motion.div>

                <WishlistButton product={product} variant="button" />
              </div>

              {inCartQuantity > 0 ? (
                <p className="mt-3 text-xs font-medium text-primary">
                  Already in your cart: {inCartQuantity} {product.unit}.{" "}
                  <Link href="/cart" className="underline hover:text-primary-hover">
                    View Cart
                  </Link>
                </p>
              ) : null}

              <div className="mt-6 rounded-2xl border border-border/70 bg-surface/60 p-4 sm:p-5">
                <h2 className="text-xs font-semibold tracking-[0.1em] text-muted-foreground uppercase">
                  Description
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-foreground/85">
                  {product.description}
                </p>
              </div>

              {product.tags && product.tags.length > 0 ? (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Tag
                    className="size-3.5 text-muted-foreground"
                    aria-hidden="true"
                  />
                  {product.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}

              {product.store ? (
                <div className="mt-5 rounded-2xl border border-border/80 bg-surface p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex size-9.5 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                      <StoreIcon className="size-4.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                        Sold by
                      </p>
                      <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                        {product.store.name}
                      </p>
                      {product.store.address ? (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="size-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{product.store.address}</span>
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}
            </motion.div>
          </motion.article>
        )}

        {!loading && !notFound && !error && product ? (
          <ProductReviews
            key={product._id}
            productId={product._id}
            onSummaryChange={handleReviewSummaryChange}
          />
        ) : null}

        {!loading && !notFound && !error && product && showRelated ? (
          <section aria-labelledby="related-products-heading" className="mt-10">
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-[11px] font-semibold tracking-[0.12em] text-primary uppercase">
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  You May Also Like
                </span>
                <h2
                  id="related-products-heading"
                  className="mt-2.5 font-heading text-2xl font-bold tracking-[-0.02em] text-foreground sm:text-3xl"
                >
                  Related Products
                </h2>
              </div>
              <Link
                href={`/shop${
                  relatedCategoryId
                    ? `?categoryId=${encodeURIComponent(relatedCategoryId)}`
                    : ""
                }`}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-lg text-sm font-semibold text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:self-auto"
              >
                Browse More
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>

            {relatedLoading ? (
              <div
                className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4"
                aria-busy="true"
                aria-label="Loading related products"
              >
                {Array.from({ length: 4 }).map((_, index) => (
                  <ProductCardSkeleton key={index} />
                ))}
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {relatedProducts.map((relatedProduct, index) => (
                  <ProductCard
                    key={relatedProduct._id}
                    product={relatedProduct}
                    index={index}
                  />
                ))}
              </div>
            )}
          </section>
        ) : null}
      </div>
    </main>
  );
}
