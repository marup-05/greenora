"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  ImageOff,
  Percent,
  RefreshCw,
  Tag,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { WishlistButton } from "@/components/wishlist/wishlist-button";
import { apiRequest, getErrorMessage } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import type { PaginatedResult, Product } from "@/lib/manager-types";

const OFFERS_DISPLAY_LIMIT = 6;
const OFFERS_FETCH_LIMIT = 50;
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function formatDiscount(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

function SpecialOfferCard({
  product,
  index,
}: {
  product: Product;
  index: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <motion.article
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
      whileInView={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      whileHover={prefersReducedMotion ? undefined : { y: -3 }}
      transition={{
        duration: 0.3,
        delay: prefersReducedMotion ? 0 : Math.min(index * 0.05, 0.25),
        ease: EASE,
      }}
      className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/30 hover:shadow-md"
    >
      <Link
        href={`/products/${product._id}`}
        aria-label={`Explore ${product.name}`}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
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
          <div className="flex size-full flex-col items-center justify-center gap-1 text-muted-foreground">
            <ImageOff className="size-6 opacity-60" aria-hidden="true" />
            <span className="text-xs">No image</span>
          </div>
        )}

        <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-destructive px-2.5 py-1 text-[11px] font-semibold leading-none tracking-wide text-destructive-foreground shadow-sm">
          -{formatDiscount(product.discountPercent)} OFF
        </span>
      </Link>

      <WishlistButton
        product={product}
        className="absolute top-3 right-3 z-10"
      />

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug tracking-[-0.01em] text-foreground sm:text-base">
          <Link
            href={`/products/${product._id}`}
            className="transition-colors hover:text-primary focus-visible:outline-none focus-visible:underline"
          >
            {product.name}
          </Link>
        </h3>

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3.5">
            <div className="flex min-w-0 flex-col">
              <span className="text-lg font-bold leading-none tracking-tight text-primary tabular-nums">
                {formatCurrency(product.effectivePrice)}
              </span>
              <span className="mt-1 text-[11px] font-medium leading-none text-muted-foreground line-through tabular-nums">
                {formatCurrency(product.price)}
              </span>
            </div>

            <motion.div
              whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              transition={{ duration: 0.14 }}
              className="shrink-0"
            >
              <Link
                href={`/products/${product._id}`}
                className="inline-flex h-8.5 items-center justify-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                Explore
                <ArrowRight
                  className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </motion.div>
          </div>
        </div>
      </div>
    </motion.article>
  );
}

function SpecialOfferSkeleton() {
  return (
    <div
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
      aria-hidden="true"
    >
      <div className="aspect-[4/3] w-full animate-pulse bg-muted" />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="h-5 w-4/5 animate-pulse rounded bg-muted" />
        <div className="mt-auto space-y-3 pt-2">
          <div className="h-6 w-28 animate-pulse rounded bg-muted" />
          <div className="h-10 w-full animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    </div>
  );
}

export function SpecialOffersSection() {
  const prefersReducedMotion = useReducedMotion();
  const [offers, setOffers] = useState<Product[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const requestKey = `offers:${reloadToken}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    apiRequest<PaginatedResult<Product>>(
      `/products?sort=discount_desc&limit=${OFFERS_FETCH_LIMIT}`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!active) return;
        const seenIds = new Set<string>();
        const discounted = (data.items ?? [])
          .filter((item) => {
            if (item.discountPercent <= 0 || seenIds.has(item._id)) {
              return false;
            }
            seenIds.add(item._id);
            return true;
          })
          .slice(0, OFFERS_DISPLAY_LIMIT);
        setOffers(discounted);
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
      aria-labelledby="special-offers-heading"
      className="w-full border-t border-border bg-surface py-14 sm:py-16 lg:py-20"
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
            <span className="inline-flex items-center gap-1.5 rounded-full border border-destructive/20 bg-destructive/10 px-3 py-1 text-[11px] font-semibold tracking-[0.12em] text-destructive uppercase">
              <Percent className="size-3.5" aria-hidden="true" />
              Limited-Time Savings
            </span>
            <h2
              id="special-offers-heading"
              className="mt-3.5 font-heading text-3xl font-bold tracking-[-0.025em] text-foreground sm:text-4xl"
            >
              Special Offers
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
              Make your weekly grocery run go further with our biggest active
              discounts—freshly updated from local partner stores.
            </p>
          </div>

          <motion.div
            whileHover={prefersReducedMotion ? undefined : { y: -1 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
            transition={{ duration: 0.15 }}
          >
            <Link
              href="/shop?sort=discount_desc"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:border-primary/30 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Browse All Deals
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </motion.div>
        </motion.div>

        {loading ? (
          <div
            className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
            aria-busy="true"
            aria-label="Loading special offers"
          >
            {Array.from({ length: OFFERS_DISPLAY_LIMIT }).map((_, index) => (
              <SpecialOfferSkeleton key={index} />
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
              Unable to load special offers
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
        ) : offers.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-6 py-14 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <Tag className="size-6" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-base font-semibold text-foreground">
              No active discounts right now
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Check back soon for fresh price drops and seasonal grocery deals.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {offers.map((product, index) => (
              <SpecialOfferCard
                key={product._id}
                product={product}
                index={index}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
