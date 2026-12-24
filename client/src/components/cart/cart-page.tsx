"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ImageOff,
  Minus,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Store as StoreIcon,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart, type CartItem } from "@/components/cart/cart-provider";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const emptySubscribe = () => () => {};

function CartSkeleton() {
  return (
    <div
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"
      aria-busy="true"
      aria-label="Loading cart"
    >
      <div className="space-y-4">
        {Array.from({ length: 2 }).map((_, index) => (
          <div
            key={index}
            className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:p-5"
          >
            <div className="aspect-[4/3] w-full shrink-0 animate-pulse rounded-xl bg-muted sm:size-24" />
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="h-5 w-24 animate-pulse rounded-full bg-muted" />
              <div className="h-5 w-3/5 animate-pulse rounded bg-muted" />
              <div className="h-4 w-32 animate-pulse rounded bg-muted" />
            </div>
            <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
              <div className="h-5 w-20 animate-pulse rounded bg-muted" />
              <div className="h-9 w-28 animate-pulse rounded-xl bg-muted" />
            </div>
          </div>
        ))}
      </div>
      <div className="h-52 animate-pulse rounded-2xl border border-border bg-card p-5 shadow-xs" />
    </div>
  );
}

function CartItemRow({ item }: { item: CartItem }) {
  const prefersReducedMotion = useReducedMotion();
  const { incrementItem, decrementItem, removeItem } = useCart();
  const [imageFailed, setImageFailed] = useState(false);

  const hasDiscount = item.discountPercent > 0;
  const lineTotal = Math.round(item.effectivePrice * item.quantity * 100) / 100;
  const atMaxStock = item.quantity >= item.stock;

  return (
    <motion.article
      layout
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={
        prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0, height: 0, marginBottom: 0 }
      }
      transition={{ duration: 0.22, ease: EASE }}
      className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:p-5"
    >
      <Link
        href={`/products/${item.productId}`}
        className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-xl border border-border bg-surface sm:size-24"
        aria-label={`View details for ${item.name}`}
      >
        {item.imageUrl && !imageFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt={item.name}
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="size-full object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <ImageOff className="size-6 opacity-60" aria-hidden="true" />
          </div>
        )}
      </Link>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-primary">
            {item.categoryName}
          </span>
          <span className="text-xs text-muted-foreground">
            per {item.unit}
          </span>
        </div>

        <h2 className="mt-1.5 truncate text-base font-semibold text-foreground">
          <Link
            href={`/products/${item.productId}`}
            className="transition-colors hover:text-primary hover:underline"
          >
            {item.name}
          </Link>
        </h2>

        {item.storeName ? (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <StoreIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{item.storeName}</span>
          </p>
        ) : null}

        <div className="mt-2 flex flex-wrap items-baseline gap-2">
          <span className="text-sm font-bold text-foreground tabular-nums">
            {formatCurrency(item.effectivePrice)}
          </span>
          {hasDiscount ? (
            <span className="text-xs text-muted-foreground line-through tabular-nums">
              {formatCurrency(item.price)}
            </span>
          ) : null}
          <span
            className={cn(
              "text-xs font-medium",
              atMaxStock ? "text-tone-amber-text" : "text-muted-foreground",
            )}
          >
            {atMaxStock
              ? `Max stock (${item.stock})`
              : `${item.stock} in stock`}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 border-t border-border pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
        <p className="text-base font-bold text-foreground tabular-nums">
          {formatCurrency(lineTotal)}
        </p>

        <div className="flex items-center gap-2">
          <div
            className="inline-flex items-center rounded-xl border border-border bg-surface p-0.5"
            role="group"
            aria-label={`Quantity controls for ${item.name}`}
          >
            <button
              type="button"
              onClick={() => decrementItem(item.productId)}
              aria-label={
                item.quantity <= 1
                  ? `Remove ${item.name} from cart`
                  : `Decrease quantity of ${item.name}`
              }
              className="inline-flex size-8 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-card hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Minus className="size-3.5" aria-hidden="true" />
            </button>

            <span
              className="min-w-8 text-center text-sm font-semibold text-foreground tabular-nums"
              aria-live="polite"
            >
              {item.quantity}
            </span>

            <button
              type="button"
              onClick={() => incrementItem(item.productId)}
              disabled={atMaxStock}
              aria-label={`Increase quantity of ${item.name}`}
              className="inline-flex size-8 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-card hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => removeItem(item.productId)}
            aria-label={`Remove ${item.name}`}
            className="inline-flex size-9 items-center justify-center rounded-xl border border-border text-muted-foreground transition-colors hover:border-destructive/30 hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </motion.article>
  );
}

export function CartPageContent() {
  const prefersReducedMotion = useReducedMotion();
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const {
    items,
    totalItems,
    subtotal,
    regularSubtotal,
    discountTotal,
    clearCart,
  } = useCart();

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-surface">
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link
              href="/shop"
              className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Continue Shopping
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Your Cart
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {totalItems === 0
                ? "Add fresh groceries from the shop to get started."
                : `${totalItems} ${totalItems === 1 ? "item" : "items"} in your cart.`}
            </p>
          </div>

          {items.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => clearCart()}
              className="gap-1.5 self-start rounded-xl text-xs font-semibold text-destructive hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive sm:self-auto"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Clear Cart
            </Button>
          ) : null}
        </div>

        {!isHydrated ? (
          <CartSkeleton />
        ) : items.length === 0 ? (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE }}
            className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-6 py-16 text-center shadow-xs"
          >
            <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <ShoppingCart className="size-7" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-foreground">
              Your cart is empty
            </h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Browse fresh produce and everyday essentials from Greenora stores
              to add items to your cart.
            </p>
            <Link
              href="/shop"
              className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover"
            >
              <ShoppingBag className="size-4" aria-hidden="true" />
              Browse Shop
            </Link>
          </motion.div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <section aria-label="Cart items" className="space-y-4">
              <AnimatePresence initial={false}>
                {items.map((item) => (
                  <CartItemRow key={item.productId} item={item} />
                ))}
              </AnimatePresence>
            </section>

            <aside aria-label="Order summary" className="lg:sticky lg:top-24 lg:self-start">
              <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
                <h2 className="text-base font-semibold text-foreground">
                  Cart Summary
                </h2>

                <dl className="mt-4 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <dt>
                      Items ({totalItems})
                    </dt>
                    <dd className="font-medium text-foreground tabular-nums">
                      {formatCurrency(regularSubtotal)}
                    </dd>
                  </div>

                  {discountTotal > 0 ? (
                    <div className="flex items-center justify-between text-tone-emerald-text">
                      <dt>Discount savings</dt>
                      <dd className="font-semibold tabular-nums">
                        -{formatCurrency(discountTotal)}
                      </dd>
                    </div>
                  ) : null}

                  <div className="flex items-center justify-between border-t border-border pt-3 text-base font-bold text-foreground">
                    <dt>Total</dt>
                    <dd className="tabular-nums">{formatCurrency(subtotal)}</dd>
                  </div>
                </dl>

                <Link
                  href="/checkout"
                  className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover"
                >
                  <ShoppingBag className="size-4" aria-hidden="true" />
                  Proceed to Checkout
                </Link>

                <Link
                  href="/shop"
                  className="mt-2.5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-border bg-background text-sm font-semibold text-foreground transition-colors hover:bg-muted"
                >
                  Add more items
                </Link>
              </div>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
