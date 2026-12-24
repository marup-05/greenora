"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Loader2,
  ShoppingBag,
  XCircle,
} from "lucide-react";
import { useCart } from "@/components/cart/cart-provider";
import { Panel, PaymentStatusBadge } from "@/components/manager/manager-ui";
import { apiRequest, getErrorMessage } from "@/lib/api";
import type { CheckoutResponse } from "@/lib/customer-types";
import { formatCurrency } from "@/lib/format";
import type { OrderPaymentStatus } from "@/lib/manager-types";

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const groupId = searchParams.get("groupId");
  const sessionId = searchParams.get("session_id");
  const { clearCart } = useCart();

  const [data, setData] = useState<CheckoutResponse | null>(null);
  const [loading, setLoading] = useState(Boolean(groupId));
  const [error, setError] = useState<string | null>(
    groupId ? null : "Missing checkout reference.",
  );

  useEffect(() => {
    if (!groupId) return;
    let active = true;

    const request = sessionId
      ? apiRequest<CheckoutResponse>("/payments/stripe/verify-session", {
          method: "POST",
          body: { checkoutGroupId: groupId, sessionId },
        })
      : apiRequest<CheckoutResponse>(`/checkouts/${groupId}`);

    request
      .then((result) => {
        if (!active) return;
        setData(result);
        // Clear cart ONLY after server-verified PAID status.
        if (result.payment?.status === "PAID") {
          clearCart({ silent: true });
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [groupId, sessionId, clearCart]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Loader2 className="size-8 animate-spin text-primary" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-muted-foreground">
          Confirming your payment status with the server...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <Panel className="mx-auto max-w-lg text-center">
        <XCircle className="mx-auto size-10 text-destructive" aria-hidden="true" />
        <h1 className="mt-3 text-xl font-bold text-foreground">
          Unable to verify checkout
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {error ?? "Checkout record could not be loaded."}
        </p>
        <Link
          href="/dashboard/orders"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
        >
          Go to My Orders
        </Link>
      </Panel>
    );
  }

  const paymentStatus = data.payment?.status ?? "PENDING";
  const isPaid = paymentStatus === "PAID";
  const isFailed =
    paymentStatus === "FAILED" ||
    paymentStatus === "CANCELLED" ||
    paymentStatus === "EXPIRED";

  return (
    <Panel className="mx-auto max-w-xl">
      <div className="text-center">
        {isPaid ? (
          <CheckCircle2
            className="mx-auto size-12 text-primary"
            aria-hidden="true"
          />
        ) : isFailed ? (
          <XCircle
            className="mx-auto size-12 text-destructive"
            aria-hidden="true"
          />
        ) : (
          <Clock
            className="mx-auto size-12 text-tone-amber-text"
            aria-hidden="true"
          />
        )}
        <h1 className="mt-3 text-2xl font-bold text-foreground">
          {isPaid
            ? "Payment Confirmed"
            : isFailed
              ? "Payment Not Completed"
              : "Confirming Payment"}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {isPaid
            ? "Thank you! Your order has been placed and your cart has been cleared."
            : isFailed
              ? "No charge was completed. Your reserved stock has been released."
              : "We are still confirming your payment with Stripe. Please check My Orders in a moment."}
        </p>
      </div>

      <dl className="mt-6 space-y-2.5 rounded-xl border border-border bg-surface/50 p-4 text-sm">
        {data.payment ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Transaction ID</dt>
              <dd className="font-mono text-xs font-semibold text-foreground">
                {data.payment.transactionId}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Payment Status</dt>
              <dd>
                <PaymentStatusBadge
                  status={paymentStatus as OrderPaymentStatus}
                />
              </dd>
            </div>
          </>
        ) : null}
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted-foreground">Total Amount</dt>
          <dd className="font-bold tabular-nums text-foreground">
            {formatCurrency(data.checkoutGroup.grandTotal)}
          </dd>
        </div>
      </dl>

      <div className="mt-5 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Orders ({data.orders.length})
        </p>
        {data.orders.map((order) => (
          <div
            key={order.id}
            className="flex items-center justify-between rounded-xl border border-border px-3.5 py-2.5 text-xs"
          >
            <div>
              <p className="font-mono font-semibold text-foreground">
                {order.orderNumber}
              </p>
              <p className="text-muted-foreground">{order.storeName}</p>
            </div>
            <span className="font-bold tabular-nums text-foreground">
              {formatCurrency(order.total)}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Link
          href="/dashboard/orders"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          <ShoppingBag className="size-4" aria-hidden="true" />
          View My Orders
        </Link>
        <Link
          href="/shop"
          className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-background px-5 text-sm font-semibold text-foreground hover:bg-muted"
        >
          Continue Shopping
        </Link>
      </div>
    </Panel>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <main className="min-h-[calc(100vh-4rem)] bg-surface px-4 py-12 sm:px-6">
      <Suspense
        fallback={
          <div className="flex justify-center py-20">
            <Loader2 className="size-8 animate-spin text-primary" />
          </div>
        }
      >
        <CheckoutSuccessContent />
      </Suspense>
    </main>
  );
}
