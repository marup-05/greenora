"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  ImageOff,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
  Store as StoreIcon,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError, apiRequest, getErrorMessage } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { formatCurrency } from "@/lib/format";
import type { Product } from "@/lib/manager-types";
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

  const [product, setProduct] = useState<Product | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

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
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="grid gap-6 rounded-3xl border border-border bg-card p-5 shadow-xs lg:grid-cols-2 lg:gap-10 lg:p-8"
          >
            {/* Image */}
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border bg-surface">
              {product.imageUrl && !imageFailed ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="size-full object-cover"
                />
              ) : (
                <div className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground">
                  <ImageOff className="size-10 opacity-60" aria-hidden="true" />
                  <span className="text-sm">Image unavailable</span>
                </div>
              )}

              {product.discountPercent > 0 ? (
                <span className="absolute top-4 left-4 inline-flex items-center rounded-full bg-destructive px-3 py-1 text-xs font-semibold text-white shadow-sm">
                  -{formatDiscount(product.discountPercent)} OFF
                </span>
              ) : null}
            </div>

            {/* Info */}
            <div className="flex flex-col">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
                  {product.category?.name ?? "Uncategorized"}
                </span>
                <span
                  className={cn(
                    "inline-flex rounded-full border px-3 py-1 text-xs font-semibold",
                    product.stock <= 0
                      ? "border-destructive/20 bg-destructive/10 text-destructive"
                      : product.stock <= product.lowStockThreshold
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700",
                  )}
                >
                  {product.stock <= 0
                    ? "Out of stock"
                    : product.stock <= product.lowStockThreshold
                      ? `Low stock (${product.stock} left)`
                      : `In stock (${product.stock} available)`}
                </span>
              </div>

              <h1 className="mt-3 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {product.name}
              </h1>

              <div className="mt-4 flex flex-wrap items-baseline gap-3">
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

              <div className="mt-6 border-t border-border pt-5">
                <h2 className="text-sm font-semibold text-foreground">
                  Description
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {product.description}
                </p>
              </div>

              {product.tags && product.tags.length > 0 ? (
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <Tag
                    className="size-3.5 text-muted-foreground"
                    aria-hidden="true"
                  />
                  {product.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}

              {product.store ? (
                <div className="mt-6 rounded-2xl border border-border bg-surface p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                      <StoreIcon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-muted-foreground">
                        Sold by
                      </p>
                      <p className="truncate text-sm font-semibold text-foreground">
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
            </div>
          </motion.article>
        )}
      </div>
    </main>
  );
}
