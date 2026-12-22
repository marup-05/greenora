"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";

const HIGHLIGHTS = [
  "Verified active stores",
  "Live stock availability",
  "Rotating daily discounts",
] as const;

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function FreshnessCtaSection() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      aria-labelledby="freshness-cta-heading"
      className="w-full bg-background py-14 sm:py-16 lg:py-20"
    >
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
          whileInView={
            prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
          }
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, ease: EASE }}
          className="relative overflow-hidden rounded-3xl border border-primary/20 bg-slate-950 shadow-md"
        >
          <Image
            src="/images/greenora-auth-banner.png"
            alt="Fresh green produce and curated grocery basket"
            fill
            sizes="(max-width: 1280px) 100vw, 1280px"
            className="object-cover object-center opacity-55"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-emerald-950/92 via-emerald-950/82 to-slate-950/55"
          />

          <div className="relative z-10 flex flex-col justify-between gap-8 px-6 py-10 sm:px-10 sm:py-12 lg:flex-row lg:items-end lg:px-14 lg:py-14">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-brand-accent uppercase backdrop-blur-xs">
                <Sparkles className="size-3.5" aria-hidden="true" />
                Ready to Restock
              </span>
              <h2
                id="freshness-cta-heading"
                className="mt-4 font-heading text-3xl font-bold leading-tight tracking-[-0.025em] text-white sm:text-4xl"
              >
                Fill Your Basket With Freshness Today
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-emerald-50/85 sm:text-base">
                Explore regular-priced staples and limited-time savings across
                active local grocers—all ready for one simple checkout.
              </p>

              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2.5 text-xs font-medium text-emerald-50/90 sm:text-sm">
                {HIGHLIGHTS.map((item) => (
                  <li key={item} className="inline-flex items-center gap-1.5">
                    <CheckCircle2
                      className="size-4 shrink-0 text-brand-accent"
                      aria-hidden="true"
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <motion.div
                whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                transition={{ duration: 0.14 }}
              >
                <Link
                  href="/shop"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-accent px-5 text-sm font-semibold text-slate-950 shadow-sm transition-colors hover:bg-lime-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-950"
                >
                  Start Shopping
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </motion.div>

              <motion.div
                whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                transition={{ duration: 0.14 }}
              >
                <Link
                  href="/shop?sort=discount_desc"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-950"
                >
                  View Special Offers
                </Link>
              </motion.div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
