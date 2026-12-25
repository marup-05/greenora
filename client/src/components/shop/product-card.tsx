"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, ImageOff, Plus, Store as StoreIcon } from "lucide-react";
import { useCart } from "@/components/cart/cart-provider";
import { StarRating } from "@/components/reviews/star-rating";
import { WishlistButton } from "@/components/wishlist/wishlist-button";
import { formatCurrency } from "@/lib/format";
import type { Product } from "@/lib/manager-types";
import { cn } from "@/lib/utils";

interface ProductCardProps {
  product: Product;
  index?: number;
}

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function formatDiscount(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

function getStockBadge(stock: number, threshold: number) {
  if (stock <= 0) {
    return {
      label: "Out of stock",
      className: "border-destructive/20 bg-destructive/10 text-destructive",
    };
  }
  if (stock <= threshold) {
    return {
      label: `Low stock (${stock})`,
      className: "border-tone-amber-border bg-tone-amber-bg text-tone-amber-text",
    };
  }
  return {
    label: "In stock",
    className: "border-tone-emerald-border bg-tone-emerald-bg text-tone-emerald-text",
  };
}

export function ProductCard({ product, index = 0 }: ProductCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const { addItem, getItemQuantity } = useCart();
  const [imageFailed, setImageFailed] = useState(false);

  const inCartQuantity = getItemQuantity(product._id);
  const isOutOfStock = product.stock <= 0;
  const atMaxStock = inCartQuantity >= product.stock;

  const categoryName =
    product.category?.name ??
    (typeof product.categoryId === "object" && product.categoryId
      ? product.categoryId.name
      : "Uncategorized");

  const storeName =
    product.store?.name ??
    (typeof product.storeId === "object" && product.storeId
      ? product.storeId.name
      : null);

  const hasDiscount = product.discountPercent > 0;
  const displayPrice = hasDiscount ? product.effectivePrice : product.price;
  const stockBadge = getStockBadge(product.stock, product.lowStockThreshold);
  const averageRating = product.averageRating ?? 0;
  const reviewCount = product.reviewCount ?? 0;

  return (
    <motion.article
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
      whileInView={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      whileHover={prefersReducedMotion ? undefined : { y: -3 }}
      transition={{
        duration: 0.3,
        delay: prefersReducedMotion ? 0 : Math.min(index * 0.04, 0.24),
        ease: EASE,
      }}
      className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/30 hover:shadow-md"
    >
      <Link
        href={`/products/${product._id}`}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        aria-label={`Explore ${product.name}`}
      >
        {product.imageUrl && !imageFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-1.5 text-muted-foreground">
            <ImageOff className="size-7 opacity-60" aria-hidden="true" />
            <span className="text-xs">No image</span>
          </div>
        )}

        <div className="pointer-events-none absolute top-3 left-3 flex flex-col items-start gap-1.5">
          {hasDiscount ? (
            <span className="inline-flex items-center rounded-full bg-destructive px-2.5 py-1 text-[11px] font-semibold leading-none tracking-wide text-destructive-foreground shadow-sm">
              -{formatDiscount(product.discountPercent)} OFF
            </span>
          ) : null}

          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none backdrop-blur-sm",
              stockBadge.className,
            )}
          >
            {stockBadge.label}
          </span>
        </div>
      </Link>

      <WishlistButton
        product={product}
        className="absolute top-3 right-3 z-10"
      />

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex max-w-[70%] truncate rounded-md bg-primary-soft px-2 py-0.5 text-[11px] font-semibold tracking-wide text-primary">
            {categoryName}
          </span>
          <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
            per {product.unit}
          </span>
        </div>

        <h3 className="mt-2.5 line-clamp-2 text-[15px] font-semibold leading-snug tracking-[-0.01em] text-foreground sm:text-base">
          <Link
            href={`/products/${product._id}`}
            className="transition-colors hover:text-primary focus-visible:outline-none focus-visible:underline"
          >
            {product.name}
          </Link>
        </h3>

        {storeName ? (
          <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
            <StoreIcon className="size-3.5 shrink-0 opacity-75" aria-hidden="true" />
            <span className="truncate">{storeName}</span>
          </p>
        ) : null}

        {reviewCount > 0 ? (
          <div className="mt-1.5 flex items-center gap-1.5 text-xs">
            <StarRating value={averageRating} size="xs" />
            <span className="font-semibold text-foreground tabular-nums">
              {averageRating.toFixed(1)}
            </span>
            <span className="text-muted-foreground">
              ({reviewCount})
            </span>
          </div>
        ) : null}

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3.5">
            <div className="flex min-w-0 flex-col">
              <span className="text-lg font-bold leading-none tracking-tight text-foreground tabular-nums">
                {formatCurrency(displayPrice)}
              </span>
              {hasDiscount ? (
                <span className="mt-1 text-[11px] font-medium leading-none text-muted-foreground line-through tabular-nums">
                  {formatCurrency(product.price)}
                </span>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <motion.div
                whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                transition={{ duration: 0.14 }}
              >
                <Link
                  href={`/products/${product._id}`}
                  className="inline-flex h-8.5 items-center justify-center gap-1 rounded-lg border border-primary/25 bg-primary-soft/70 px-3 text-xs font-semibold text-primary transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  Explore
                  <ArrowRight
                    className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </motion.div>

              <motion.button
                type="button"
                whileHover={
                  prefersReducedMotion || isOutOfStock || atMaxStock
                    ? undefined
                    : { scale: 1.06 }
                }
                whileTap={
                  prefersReducedMotion || isOutOfStock || atMaxStock
                    ? undefined
                    : { scale: 0.92 }
                }
                transition={{ duration: 0.14 }}
                onClick={() => addItem(product, 1)}
                disabled={isOutOfStock || atMaxStock}
                aria-label={
                  isOutOfStock
                    ? `${product.name} is out of stock`
                    : atMaxStock
                      ? `Maximum stock reached for ${product.name}`
                      : `Add ${product.name} to cart`
                }
                title={
                  isOutOfStock
                    ? "Out of stock"
                    : atMaxStock
                      ? "Maximum available stock in cart"
                      : "Add to cart"
                }
                className="inline-flex size-8.5 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-primary"
              >
                <Plus className="size-4" aria-hidden="true" />
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    </motion.article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
      aria-hidden="true"
    >
      <div className="aspect-[4/3] w-full animate-pulse bg-muted" />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="h-5 w-24 animate-pulse rounded-full bg-muted" />
          <div className="h-4 w-12 animate-pulse rounded bg-muted" />
        </div>
        <div className="h-5 w-4/5 animate-pulse rounded bg-muted" />
        <div className="h-4 w-28 animate-pulse rounded bg-muted" />
        <div className="mt-auto space-y-3 pt-2">
          <div className="h-6 w-24 animate-pulse rounded bg-muted" />
          <div className="h-10 w-full animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    </div>
  );
}
