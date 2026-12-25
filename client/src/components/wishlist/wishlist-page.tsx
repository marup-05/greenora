"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  Heart,
  ImageOff,
  LogIn,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  Store as StoreIcon,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/components/cart/cart-provider";
import { WishlistButton } from "@/components/wishlist/wishlist-button";
import { useWishlist } from "@/components/wishlist/wishlist-provider";
import { authClient } from "@/lib/auth-client";
import { formatCurrency } from "@/lib/format";
import type { Product } from "@/lib/manager-types";
import { getRoleHome, normalizeUserRole } from "@/lib/redirect";
import { cn } from "@/lib/utils";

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
    className:
      "border-tone-emerald-border bg-tone-emerald-bg text-tone-emerald-text",
  };
}

function WishlistPageShell({
  header,
  children,
}: {
  header: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="min-h-[calc(100vh-4rem)] bg-surface">
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {header}
        {children}
      </div>
    </main>
  );
}

function WishlistSkeletonGrid() {
  return (
    <div
      className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
      aria-busy="true"
      aria-label="Loading wishlist"
    >
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
          aria-hidden="true"
        >
          <div className="aspect-[4/3] w-full animate-pulse bg-muted" />
          <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="h-5 w-24 animate-pulse rounded-full bg-muted" />
              <div className="h-4 w-12 animate-pulse rounded bg-muted" />
            </div>
            <div className="h-5 w-4/5 animate-pulse rounded bg-muted" />
            <div className="h-4 w-28 animate-pulse rounded bg-muted" />
            <div className="mt-auto space-y-3 border-t border-border/60 pt-3.5">
              <div className="h-6 w-24 animate-pulse rounded bg-muted" />
              <div className="h-9.5 w-full animate-pulse rounded-lg bg-muted" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function WishlistCard({
  product,
  index,
}: {
  product: Product;
  index: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const { addItem, getItemQuantity } = useCart();
  const { removeFromWishlist, isPending } = useWishlist();
  const [imageFailed, setImageFailed] = useState(false);

  const inCartQuantity = getItemQuantity(product._id);
  const isOutOfStock = product.stock <= 0;
  const atMaxStock = inCartQuantity >= product.stock;
  const pending = isPending(product._id);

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
      layout
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
      transition={{
        duration: 0.26,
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

        <h2 className="mt-2.5 line-clamp-2 text-[15px] font-semibold leading-snug tracking-[-0.01em] text-foreground sm:text-base">
          <Link
            href={`/products/${product._id}`}
            className="transition-colors hover:text-primary focus-visible:outline-none focus-visible:underline"
          >
            {product.name}
          </Link>
        </h2>

        {storeName ? (
          <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
            <StoreIcon
              className="size-3.5 shrink-0 opacity-75"
              aria-hidden="true"
            />
            <span className="truncate">{storeName}</span>
          </p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-baseline gap-2">
          <span className="text-lg font-bold leading-none tracking-tight text-foreground tabular-nums">
            {formatCurrency(displayPrice)}
          </span>
          {hasDiscount ? (
            <span className="text-xs font-medium leading-none text-muted-foreground line-through tabular-nums">
              {formatCurrency(product.price)}
            </span>
          ) : null}
        </div>

        <div className="mt-auto pt-4">
          <div className="grid gap-2 border-t border-border/60 pt-3.5 min-[430px]:grid-cols-[minmax(0,1fr)_auto]">
            <motion.button
              type="button"
              whileTap={
                prefersReducedMotion || isOutOfStock || atMaxStock
                  ? undefined
                  : { scale: 0.97 }
              }
              transition={{ duration: 0.12 }}
              onClick={() => addItem(product, 1)}
              disabled={isOutOfStock || atMaxStock}
              className="inline-flex h-9.5 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-primary"
            >
              <ShoppingCart className="size-4" aria-hidden="true" />
              {isOutOfStock
                ? "Out of Stock"
                : atMaxStock
                  ? `Max in Cart (${inCartQuantity})`
                  : inCartQuantity > 0
                    ? `Add to Cart (${inCartQuantity})`
                    : "Add to Cart"}
            </motion.button>

            <button
              type="button"
              onClick={() => removeFromWishlist(product._id)}
              disabled={pending}
              aria-label={`Remove ${product.name} from wishlist`}
              className="inline-flex h-9.5 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-muted-foreground transition-colors hover:border-destructive/35 hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Remove
            </button>
          </div>
        </div>
      </div>
    </motion.article>
  );
}

export function WishlistPageContent() {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const role = session?.user
    ? normalizeUserRole((session.user as Record<string, unknown>).role)
    : null;
  const isCustomerSession = Boolean(session?.user) && role === "CUSTOMER";
  const { items, totalItems, loading, error, refreshWishlist } = useWishlist();

  const pageLoading =
    sessionPending || (isCustomerSession && loading);

  const header = (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <Link
          href="/shop"
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Continue Shopping
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
          <Heart className="size-3.5" aria-hidden="true" />
          Saved Favorites
        </span>
        <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          My Wishlist
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {pageLoading
            ? "Loading your saved items..."
            : isCustomerSession && totalItems > 0
              ? `${totalItems} ${totalItems === 1 ? "item" : "items"} saved for later.`
              : "Save your favorite groceries to revisit them anytime."}
        </p>
      </div>
    </div>
  );

  if (sessionPending) {
    return (
      <WishlistPageShell header={header}>
        <WishlistSkeletonGrid />
      </WishlistPageShell>
    );
  }

  if (!session?.user) {
    return (
      <WishlistPageShell header={header}>
        <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-6 py-16 text-center shadow-xs">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Heart className="size-7" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-foreground">
            Sign in to view your wishlist
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            Save your favorite groceries and keep them synced to your account
            across devices.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/login?redirect=%2Fwishlist"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover"
            >
              <LogIn className="size-4" aria-hidden="true" />
              Sign In
            </Link>
            <Link
              href="/shop"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              <ShoppingBag className="size-4" aria-hidden="true" />
              Browse Shop
            </Link>
          </div>
        </div>
      </WishlistPageShell>
    );
  }

  if (role !== "CUSTOMER") {
    return (
      <WishlistPageShell header={header}>
        <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-6 py-16 text-center shadow-xs">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Heart className="size-7" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-foreground">
            Wishlist is for customer accounts
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            Switch to a customer account to save and sync favorite products.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href={getRoleHome(role ?? "CUSTOMER")}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover"
            >
              Go to Dashboard
            </Link>
            <Link
              href="/shop"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              Browse Shop
            </Link>
          </div>
        </div>
      </WishlistPageShell>
    );
  }

  if (loading) {
    return (
      <WishlistPageShell header={header}>
        <WishlistSkeletonGrid />
      </WishlistPageShell>
    );
  }

  if (error) {
    return (
      <WishlistPageShell header={header}>
        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-2xl border border-destructive/25 bg-card px-6 py-14 text-center shadow-xs"
        >
          <span className="flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <AlertCircle className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-foreground">
            Unable to load your wishlist
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {error}
          </p>
          <Button
            type="button"
            onClick={refreshWishlist}
            className="mt-5 gap-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      </WishlistPageShell>
    );
  }

  if (items.length === 0) {
    return (
      <WishlistPageShell header={header}>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: EASE }}
          className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-6 py-16 text-center shadow-xs"
        >
          <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Heart className="size-7" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-foreground">
            Your wishlist is empty
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            Tap the heart on any product to save it here for later.
          </p>
          <Link
            href="/shop"
            className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover"
          >
            <ShoppingBag className="size-4" aria-hidden="true" />
            Browse Shop
          </Link>
        </motion.div>
      </WishlistPageShell>
    );
  }

  return (
    <WishlistPageShell header={header}>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence initial={false}>
          {items.map((product, index) => (
            <WishlistCard key={product._id} product={product} index={index} />
          ))}
        </AnimatePresence>
      </div>
    </WishlistPageShell>
  );
}
