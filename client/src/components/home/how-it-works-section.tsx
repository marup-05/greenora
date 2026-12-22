"use client";

import { motion, useReducedMotion } from "motion/react";
import { PackageCheck, Search, ShoppingBasket } from "lucide-react";

const STEPS = [
  {
    number: "01",
    title: "Browse Local Stores",
    description:
      "Explore fresh produce, pantry staples, and active deals across verified Greenora partner stores with real-time stock status.",
    icon: Search,
  },
  {
    number: "02",
    title: "Build One Unified Cart",
    description:
      "Add groceries from your favorite categories in seconds—adjust quantities effortlessly and keep track of every item in one place.",
    icon: ShoppingBasket,
  },
  {
    number: "03",
    title: "Enjoy Doorstep Delivery",
    description:
      "Complete your order with confidence and let our partner stores prepare and deliver your essentials fresh to your home.",
    icon: PackageCheck,
  },
] as const;

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function HowItWorksSection() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      aria-labelledby="how-it-works-heading"
      className="w-full border-t border-border bg-surface py-16 sm:py-20"
    >
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
          whileInView={
            prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
          }
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4, ease: EASE }}
          className="mx-auto mb-12 max-w-2xl text-center"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/15 bg-primary-soft px-3.5 py-1 text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">
            How It Works
          </span>
          <h2
            id="how-it-works-heading"
            className="mt-3.5 font-heading text-3xl font-bold tracking-[-0.025em] text-foreground sm:text-4xl"
          >
            From Shelf to Kitchen in Three Steps
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
            A clean, straightforward grocery flow crafted to save you time on
            every weekly restock.
          </p>
        </motion.div>

        <div className="relative grid gap-6 md:grid-cols-3">
          {/* Subtle connecting line on desktop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-11 right-16 left-16 hidden h-px bg-gradient-to-r from-transparent via-primary/25 to-transparent md:block"
          />

          {STEPS.map((step, index) => {
            const Icon = step.icon;

            return (
              <motion.article
                key={step.number}
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 22 }
                }
                whileInView={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
                }
                viewport={{ once: true, amount: 0.2 }}
                whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                transition={{
                  duration: 0.4,
                  delay: prefersReducedMotion ? 0 : index * 0.08,
                  ease: EASE,
                }}
                className="relative flex h-full flex-col rounded-2xl border border-border/80 bg-card p-6 shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/30 hover:shadow-md sm:p-7"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary shadow-2xs">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="font-heading text-2xl font-bold tracking-tight text-primary/25 tabular-nums">
                    {step.number}
                  </span>
                </div>

                <h3 className="mt-5 font-heading text-lg font-semibold tracking-[-0.015em] text-foreground">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
