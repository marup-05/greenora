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
] as const;

export function SiteFooter() {
  const pathname = usePathname();

  if (HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return null;
  }

  return (
    <footer className="w-full border-t border-footer-border bg-footer-bg text-footer-foreground">
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
          {/* Brand */}
          <div className="max-w-xs">
            <Link
              href="/"
              aria-label="Greenora Home"
              className="inline-flex rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:ring-offset-2 focus-visible:ring-offset-footer-bg"
            >
              <GreenoraLogo className="[&_span]:text-white [&_span>span]:text-brand-accent" />
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-footer-muted">
              Smart multi-store grocery marketplace bringing fresh produce,
              pantry staples, and daily deals together in one seamless platform.
            </p>
          </div>

          {/* Navigation */}
          <nav aria-label="Footer navigation">
            <h3 className="text-xs font-semibold tracking-[0.12em] text-brand-accent uppercase">
              Navigation
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {NAV_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-footer-muted transition-colors hover:text-footer-strong focus-visible:outline-none focus-visible:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Shop */}
          <nav aria-label="Shop links">
            <h3 className="text-xs font-semibold tracking-[0.12em] text-brand-accent uppercase">
              Shop
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {SHOP_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-footer-muted transition-colors hover:text-footer-strong focus-visible:outline-none focus-visible:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Customer Support */}
          <div>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-brand-accent uppercase">
              Customer Support
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {SUPPORT_LINKS.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="inline-flex items-center gap-1 text-footer-muted transition-colors hover:text-footer-strong focus-visible:outline-none focus-visible:underline"
                  >
                    {link.label}
                    <ArrowUpRight className="size-3.5 opacity-70" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-relaxed text-footer-subtle">
              Orders are fulfilled directly by active Greenora partner stores.
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-2 border-t border-footer-border pt-5 text-xs text-footer-subtle sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Greenora. All rights reserved.</p>
          <p>Fresh groceries from trusted local stores.</p>
        </div>
      </div>
    </footer>
  );
}
