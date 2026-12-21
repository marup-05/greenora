"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, ImageOff, Store as StoreIcon } from "lucide-react";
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
      className: "border-amber-200 bg-amber-50 text-amber-800",
    };
  }
  return {
    label: "In stock",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  };
}

export function ProductCard({ product, index = 0 }: ProductCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const [imageFailed, setImageFailed] = useState(false);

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

  return (
    <motion.article
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{
        duration: 0.28,
        delay: prefersReducedMotion ? 0 : Math.min(index * 0.035, 0.24),
        ease: EASE,
      }}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
    >
      <Link
        href={`/products/${product._id}`}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        aria-label={`View details for ${product.name}`}
      >
        {product.imageUrl && !imageFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-1.5 text-muted-foreground">
            <ImageOff className="size-7 opacity-60" aria-hidden="true" />
            <span className="text-xs">No image</span>
          </div>
        )}

        <div className="pointer-events-none absolute top-3 right-3 left-3 flex items-start justify-between gap-2">
          {hasDiscount ? (
            <span className="inline-flex items-center rounded-full bg-destructive px-2.5 py-1 text-[11px] font-semibold leading-none text-white shadow-sm">
              -{formatDiscount(product.discountPercent)} OFF
            </span>
          ) : (
            <span />
          )}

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

      <div className="flex flex-1 flex-col p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex max-w-full truncate rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-primary">
            {categoryName}
          </span>
          <span className="shrink-0 text-xs font-medium text-muted-foreground">
            per {product.unit}
          </span>
        </div>

        <h3 className="line-clamp-2 text-base font-semibold leading-snug text-foreground">
          <Link
            href={`/products/${product._id}`}
            className="transition-colors hover:text-primary focus-visible:outline-none focus-visible:underline"
          >
            {product.name}
          </Link>
        </h3>

        {storeName ? (
          <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
            <StoreIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{storeName}</span>
          </p>
        ) : null}

        <div className="mt-auto pt-4">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold tracking-tight text-foreground tabular-nums">
              {formatCurrency(displayPrice)}
            </span>
            {hasDiscount ? (
              <span className="text-xs font-medium text-muted-foreground line-through tabular-nums">
                {formatCurrency(product.price)}
              </span>
            ) : null}
          </div>

          <Link
            href={`/products/${product._id}`}
            className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            View Details
            <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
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
