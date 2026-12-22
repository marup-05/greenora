"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  RefreshCw,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  ProductCard,
  ProductCardSkeleton,
} from "@/components/shop/product-card";
import { apiRequest, getErrorMessage } from "@/lib/api";
import type { PaginatedResult, Product } from "@/lib/manager-types";

const FEATURED_LIMIT = 6;
const FEATURED_FETCH_LIMIT = 50;
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

async function fetchFeaturedProducts(signal: AbortSignal): Promise<Product[]> {
  const seenIds = new Set<string>();
  const nonDiscounted: Product[] = [];
  const discounted: Product[] = [];

  let page = 1;
  let totalPages = 1;

  while (page <= totalPages && nonDiscounted.length < FEATURED_LIMIT) {
    const data = await apiRequest<PaginatedResult<Product>>(
      `/products?page=${page}&limit=${FEATURED_FETCH_LIMIT}&sort=newest`,
      { signal },
    );

    const items = data.items ?? [];
    for (const item of items) {
      if (seenIds.has(item._id)) continue;
      seenIds.add(item._id);
      if (item.discountPercent > 0) {
        discounted.push(item);
      } else {
        nonDiscounted.push(item);
      }
    }

    totalPages = data.meta?.totalPages ?? 1;
    if (items.length === 0) break;
    page += 1;
  }

  return [...nonDiscounted, ...discounted].slice(0, FEATURED_LIMIT);
}

export function FeaturedProductsSection() {
  const prefersReducedMotion = useReducedMotion();
  const [products, setProducts] = useState<Product[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const requestKey = `featured:${reloadToken}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    fetchFeaturedProducts(controller.signal)
      .then((selected) => {
        if (!active) return;
        setProducts(selected);
        setError(null);
      })
      .catch((requestError: unknown) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          return;
        }
        if (!active) return;
        const message = getErrorMessage(requestError);
        setError(message);
        toast.error(message);
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [requestKey]);

  return (
    <section
      aria-labelledby="featured-products-heading"
      className="w-full bg-background py-14 sm:py-16 lg:py-20"
    >
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
          whileInView={
            prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
          }
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.35, ease: EASE }}
          className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/15 bg-primary-soft px-3 py-1 text-[11px] font-semibold tracking-[0.12em] text-primary uppercase">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Curated Essentials
            </span>
            <h2
              id="featured-products-heading"
              className="mt-3.5 font-heading text-3xl font-bold tracking-[-0.025em] text-foreground sm:text-4xl"
            >
              Featured Products
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
              Discover everyday groceries hand-selected from trusted Greenora
              partner stores—prioritizing fresh, regular-priced staples ready
              for your basket.
            </p>
          </div>

          <motion.div
            whileHover={prefersReducedMotion ? undefined : { y: -1 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
            transition={{ duration: 0.15 }}
          >
            <Link
              href="/shop"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-primary/25 bg-primary-soft px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              View All Products
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </motion.div>
        </motion.div>

        {loading ? (
          <div
            className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
            aria-busy="true"
            aria-label="Loading featured products"
          >
            {Array.from({ length: FEATURED_LIMIT }).map((_, index) => (
              <ProductCardSkeleton key={index} />
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col items-center justify-center rounded-2xl border border-destructive/25 bg-card px-6 py-14 text-center shadow-xs"
          >
            <span className="flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
              <AlertCircle className="size-6" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-base font-semibold text-foreground">
              Unable to load featured products
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {error}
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
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-surface px-6 py-14 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <ShoppingBag className="size-6" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-base font-semibold text-foreground">
              No featured products yet
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Fresh groceries will appear here as soon as partner stores list
              them.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product, index) => (
              <ProductCard key={product._id} product={product} index={index} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
