import type { Metadata } from "next";
import { Suspense } from "react";
import { ShopCatalog } from "@/components/shop/shop-catalog";
import { ProductCardSkeleton } from "@/components/shop/product-card";

export const metadata: Metadata = {
  title: "Shop",
  description:
    "Browse fresh groceries by category, store, price range, and availability on Greenora.",
};

function ShopFallback() {
  return (
    <main className="min-h-[calc(100vh-4rem)] bg-surface">
      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div className="mb-6 space-y-2">
          <div className="h-6 w-36 animate-pulse rounded-full bg-muted" />
          <div className="h-9 w-56 animate-pulse rounded bg-muted" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-muted" />
        </div>
        <div className="mb-6 h-36 w-full animate-pulse rounded-2xl bg-card" />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <ProductCardSkeleton key={index} />
          ))}
        </div>
      </div>
    </main>
  );
}

export default function ShopPage() {
  return (
    <Suspense fallback={<ShopFallback />}>
      <ShopCatalog />
    </Suspense>
  );
}
