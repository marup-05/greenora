"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { GreenoraLogo } from "@/components/brand/greenora-logo";

const HIDDEN_PREFIXES = [
  "/manager",
  "/admin",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
] as const;

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop" },
  { href: "/shop?sort=discount_desc", label: "Special Offers" },
  { href: "/cart", label: "Shopping Cart" },
] as const;

const SHOP_LINKS = [
  { href: "/shop?sort=newest", label: "Newest Arrivals" },
  { href: "/shop?inStock=true", label: "In-Stock Essentials" },
  { href: "/shop?sort=price_asc", label: "Value Picks" },
  { href: "/shop?sort=discount_desc", label: "Top Discounts" },
] as const;

const SUPPORT_LINKS = [
  { href: "/login", label: "Sign In" },
  { href: "/register", label: "Create Account" },
  { href: "/cart", label: "Review Your Cart" },
] as const;

export function SiteFooter() {
  const pathname = usePathname();

  if (HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return null;
  }

  return (
    <footer className="w-full border-t border-border bg-surface/80">
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
          {/* Brand */}
          <div className="max-w-xs">
            <Link
              href="/"
              aria-label="Greenora Home"
              className="inline-flex rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <GreenoraLogo />
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Smart multi-store grocery marketplace bringing fresh produce,
              pantry staples, and daily deals together in one unified cart.
            </p>
          </div>

          {/* Navigation */}
          <nav aria-label="Footer navigation">
            <h3 className="text-xs font-semibold tracking-[0.1em] text-foreground uppercase">
              Navigation
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {NAV_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Shop */}
          <nav aria-label="Shop links">
            <h3 className="text-xs font-semibold tracking-[0.1em] text-foreground uppercase">
              Shop
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {SHOP_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Customer Support */}
          <div>
            <h3 className="text-xs font-semibold tracking-[0.1em] text-foreground uppercase">
              Customer Support
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {SUPPORT_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:underline"
                  >
                    {link.label}
                    <ArrowUpRight className="size-3.5 opacity-60" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Orders are fulfilled directly by active Greenora partner stores.
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-2 border-t border-border/70 pt-5 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Greenora. All rights reserved.</p>
          <p>Fresh groceries from trusted local stores.</p>
        </div>
      </div>
    </footer>
  );
}
