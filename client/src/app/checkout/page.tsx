"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  CreditCard,
  Loader2,
  Lock,
  ShoppingCart,
  Store,
} from "lucide-react";
import { useCart, type CartItem } from "@/components/cart/cart-provider";
import {
  Field,
  inputClass,
  Panel,
  Skeleton,
  textareaClass,
} from "@/components/manager/manager-ui";
import { Button } from "@/components/ui/button";
import { apiRequest, getErrorMessage } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import type { CheckoutResponse } from "@/lib/customer-types";
import { formatCurrency } from "@/lib/format";
import { normalizeUserRole } from "@/lib/redirect";

const emptySubscribe = () => () => {};

export default function CheckoutPage() {
  const router = useRouter();
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const { data: session, isPending } = authClient.useSession();
  const { items, subtotal, regularSubtotal, discountTotal } = useCart();

  const [name, setName] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const effectiveName = name ?? session?.user?.name ?? "";

  const role = session?.user
    ? normalizeUserRole((session.user as Record<string, unknown>).role)
    : null;

  useEffect(() => {
    if (isPending) return;
    if (!session?.user) {
      router.replace("/login?redirect=%2Fcheckout");
    }
  }, [isPending, session, router]);

  const groupedByStore = useMemo(() => {
    const map = new Map<
      string,
      { storeName: string; items: CartItem[]; total: number }
    >();
    for (const item of items) {
      const key = item.storeId ?? "unknown";
      const existing = map.get(key) ?? {
        storeName: item.storeName ?? "Greenora Store",
        items: [],
        total: 0,
      };
      existing.items.push(item);
      existing.total =
        Math.round(
          (existing.total + item.effectivePrice * item.quantity) * 100,
        ) / 100;
      map.set(key, existing);
    }
    return Array.from(map.entries()).map(([storeId, value]) => ({
      storeId,
      ...value,
    }));
  }, [items]);

  const validate = () => {
    const next: Record<string, string> = {};
    if (effectiveName.trim().length < 2) {
      next.name = "Please enter your full name (at least 2 characters).";
    }
    if (phone.trim().length < 6) {
      next.phone = "Please enter a valid phone number.";
    }
    if (address.trim().length < 5) {
      next.address = "Please enter your full delivery address.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate() || items.length === 0) return;

    setSubmitting(true);
    try {
      const response = await apiRequest<CheckoutResponse>("/checkouts", {
        method: "POST",
        body: {
          items: items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          })),
          deliveryInfo: {
            name: effectiveName.trim(),
            phone: phone.trim(),
            address: address.trim(),
            ...(note.trim() ? { note: note.trim() } : {}),
          },
          paymentMethod: "STRIPE",
        },
      });

      if (response.checkoutUrl) {
        window.location.href = response.checkoutUrl;
        return;
      }

      toast.error("Unable to start Stripe checkout session.");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (!isHydrated || isPending || !session?.user) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <Skeleton className="h-9 w-48" />
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Skeleton className="h-96 w-full rounded-2xl" />
          <Skeleton className="h-80 w-full rounded-2xl" />
        </div>
      </main>
    );
  }

  if (role !== "CUSTOMER") {
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-foreground">
          Customer account required
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Please sign in with a customer account to place an order.
        </p>
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="mx-auto flex min-h-[60vh] w-full max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          <ShoppingCart className="size-7" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-2xl font-bold text-foreground">
          Your cart is empty
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Add products to your cart before proceeding to checkout.
        </p>
        <Link
          href="/shop"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover"
        >
          Browse Shop
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-surface">
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <Link
          href="/cart"
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Cart
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Checkout
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter your delivery details and complete payment securely with Stripe.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
          noValidate
        >
          <Panel className="space-y-4">
            <h2 className="text-base font-semibold text-foreground">
              Delivery Information
            </h2>

            <Field label="Full Name" htmlFor="checkout-name" required error={errors.name}>
              <input
                id="checkout-name"
                type="text"
                value={effectiveName}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className={inputClass}
                aria-invalid={Boolean(errors.name)}
              />
            </Field>

            <Field label="Phone Number" htmlFor="checkout-phone" required error={errors.phone}>
              <input
                id="checkout-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+880 1XXX-XXXXXX"
                className={inputClass}
                aria-invalid={Boolean(errors.phone)}
              />
            </Field>

            <Field label="Delivery Address" htmlFor="checkout-address" required error={errors.address}>
              <textarea
                id="checkout-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House, road, area, city"
                className={textareaClass}
                aria-invalid={Boolean(errors.address)}
              />
            </Field>

            <Field label="Delivery Note (optional)" htmlFor="checkout-note">
              <input
                id="checkout-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Any special instructions for delivery"
                className={inputClass}
              />
            </Field>
          </Panel>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <Panel>
              <h2 className="text-base font-semibold text-foreground">
                Order Summary
              </h2>
              {groupedByStore.length > 1 ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Your cart contains items from {groupedByStore.length} stores.
                  Separate store orders will be created and linked to one Stripe
                  payment.
                </p>
              ) : null}

              <div className="mt-4 space-y-4">
                {groupedByStore.map((group) => (
                  <div
                    key={group.storeId}
                    className="rounded-xl border border-border/70 bg-surface/50 p-3"
                  >
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Store className="size-3.5 text-primary" aria-hidden="true" />
                      {group.storeName}
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs">
                      {group.items.map((item) => (
                        <li
                          key={item.productId}
                          className="flex items-center justify-between gap-2 text-muted-foreground"
                        >
                          <span className="truncate">
                            {item.name} × {item.quantity}
                          </span>
                          <span className="shrink-0 font-medium tabular-nums text-foreground">
                            {formatCurrency(item.effectivePrice * item.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <dl className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <dt>Subtotal</dt>
                  <dd className="tabular-nums text-foreground">
                    {formatCurrency(regularSubtotal)}
                  </dd>
                </div>
                {discountTotal > 0 ? (
                  <div className="flex justify-between text-tone-emerald-text">
                    <dt>Discount</dt>
                    <dd className="font-semibold tabular-nums">
                      -{formatCurrency(discountTotal)}
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-border pt-3 text-base font-bold text-foreground">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{formatCurrency(subtotal)}</dd>
                </div>
              </dl>

              <Button
                type="submit"
                disabled={submitting}
                className="mt-5 h-11 w-full gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Redirecting to Stripe...
                  </>
                ) : (
                  <>
                    <CreditCard className="size-4" aria-hidden="true" />
                    Pay {formatCurrency(subtotal)} with Stripe
                  </>
                )}
              </Button>

              <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                <Lock className="size-3" aria-hidden="true" />
                Prices and payments are verified server-side via Stripe.
              </p>
            </Panel>
          </aside>
        </form>
      </div>
    </main>
  );
}
