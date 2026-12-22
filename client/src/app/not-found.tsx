import Link from "next/link";
import { ArrowLeft, Home, ShoppingBag } from "lucide-react";
import { GreenoraLogo } from "@/components/brand/greenora-logo";

export default function NotFound() {
  return (
    <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-surface px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-lg flex-col items-center rounded-3xl border border-border bg-card px-6 py-12 text-center shadow-xs sm:px-10 sm:py-14">
        <GreenoraLogo className="mb-6" />

        <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary-soft px-3.5 py-1 text-xs font-semibold tracking-[0.14em] text-primary uppercase">
          Error 404
        </span>

        <h1 className="mt-4 font-heading text-3xl font-bold tracking-[-0.025em] text-foreground sm:text-4xl">
          Page not found
        </h1>

        <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground sm:text-base">
          The page you are looking for doesn&apos;t exist, may have been moved,
          or the link might be incorrect.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Home className="size-4" aria-hidden="true" />
            Return Home
          </Link>

          <Link
            href="/shop"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <ShoppingBag className="size-4" aria-hidden="true" />
            Browse Shop
          </Link>
        </div>

        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Go back to Greenora
        </Link>
      </div>
    </main>
  );
}
