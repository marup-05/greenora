"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2, ShoppingCart, XCircle } from "lucide-react";
import { Panel } from "@/components/manager/manager-ui";
import { apiRequest } from "@/lib/api";

function CheckoutCancelledContent() {
  const searchParams = useSearchParams();
  const groupId = searchParams.get("groupId");
  const [status, setStatus] = useState<"cancelling" | "done">(
    groupId ? "cancelling" : "done",
  );

  useEffect(() => {
    if (!groupId) return;
    let active = true;

    apiRequest(`/checkouts/${groupId}/cancel`, { method: "POST" })
      .catch(() => {
        // Ignore if already cancelled or expired; customer cart remains intact.
      })
      .finally(() => {
        if (active) setStatus("done");
      });

    return () => {
      active = false;
    };
  }, [groupId]);

  return (
    <Panel className="mx-auto max-w-lg text-center">
      {status === "cancelling" ? (
        <Loader2 className="mx-auto size-10 animate-spin text-primary" aria-hidden="true" />
      ) : (
        <XCircle className="mx-auto size-12 text-tone-amber-text" aria-hidden="true" />
      )}
      <h1 className="mt-3 text-2xl font-bold text-foreground">
        Checkout Cancelled
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Your payment was not completed and any reserved stock is released. Your
        cart items are still saved so you can try again anytime.
      </p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Link
          href="/cart"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          <ShoppingCart className="size-4" aria-hidden="true" />
          Return to Cart
        </Link>
        <Link
          href="/dashboard/orders"
          className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-background px-5 text-sm font-semibold text-foreground hover:bg-muted"
        >
          View My Orders
        </Link>
      </div>
    </Panel>
  );
}

export default function CheckoutCancelledPage() {
  return (
    <main className="min-h-[calc(100vh-4rem)] bg-surface px-4 py-12 sm:px-6">
      <Suspense
        fallback={
          <div className="flex justify-center py-20">
            <Loader2 className="size-8 animate-spin text-primary" />
          </div>
        }
      >
        <CheckoutCancelledContent />
      </Suspense>
    </main>
  );
}
