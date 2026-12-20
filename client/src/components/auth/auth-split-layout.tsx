
"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  Leaf,
  ShieldCheck,
  Store,
  Truck,
  ShoppingBasket,
} from "lucide-react";

interface AuthSplitLayoutProps {
  badge: string;
  headline: string;
  subtitle: string;
  children: ReactNode;
}

const EASE_OUT_EXPO: [number, number, number, number] = [
  0.22, 1, 0.36, 1,
];

const HIGHLIGHTS = [
  {
    icon: Leaf,
    title: "Organic & Farm-Fresh",
  },
  {
    icon: ShieldCheck,
    title: "Secure & Trusted",
  },
  {
    icon: Truck,
    title: "Fast Delivery",
  },
];

export function AuthSplitLayout({
  badge,
  headline,
  subtitle,
  children,
}: AuthSplitLayoutProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-surface">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] w-full max-w-7xl grid-cols-1 items-stretch gap-0 px-0 lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-8">

        {/* Grocery Banner */}
        <motion.aside
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, x: -24 }
          }
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.65, ease: EASE_OUT_EXPO }}
          className="relative isolate flex min-h-[390px] flex-col justify-between overflow-hidden bg-[#064E32] px-6 py-9 text-white sm:min-h-[430px] sm:px-10 lg:col-span-5 lg:min-h-full lg:rounded-3xl lg:px-9 lg:py-10 lg:shadow-xl"
        >
          {/* Background Image */}
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-20 bg-cover bg-center"
            style={{
              backgroundImage: "url('/images/greenora-auth-banner.png')",
            }}
          />

          {/* Dark Gradient Overlay */}
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-gradient-to-b from-[#052e20]/90 via-[#064e32]/35 to-[#052e20]/90"
          />

          {/* Decorative Glow */}
          <motion.div
            aria-hidden="true"
            animate={
              prefersReducedMotion
                ? undefined
                : {
                    opacity: [0.12, 0.25, 0.12],
                    scale: [1, 1.12, 1],
                  }
            }
            transition={{
              duration: 7,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            className="pointer-events-none absolute -right-20 -top-20 -z-10 size-72 rounded-full bg-lime-400 blur-3xl"
          />

          {/* Banner Content */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.6,
              delay: prefersReducedMotion ? 0 : 0.12,
              ease: EASE_OUT_EXPO,
            }}
            className="relative z-10"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold tracking-wide text-lime-200 backdrop-blur-md">
              <ShoppingBasket
                className="size-4 text-lime-300"
                aria-hidden="true"
              />
              {badge}
            </span>

            <h1 className="mt-7 max-w-md text-3xl font-extrabold leading-[1.15] tracking-tight text-white sm:text-4xl lg:text-[2.65rem]">
              {headline}
            </h1>

            <p className="mt-4 max-w-md text-sm leading-7 text-white/85 sm:text-base">
              {subtitle}
            </p>
          </motion.div>

          {/* Bottom Highlights */}
          <div className="relative z-10 mt-12">
            <div className="mb-5 flex items-center gap-2">
              <span className="h-px flex-1 bg-white/25" />
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-lime-200">
                The Greenora Promise
              </span>
              <span className="h-px flex-1 bg-white/25" />
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {HIGHLIGHTS.map((item, index) => {
                const Icon = item.icon;

                return (
                  <motion.div
                    key={item.title}
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: 14 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.5,
                      delay: prefersReducedMotion
                        ? 0
                        : 0.25 + index * 0.12,
                      ease: EASE_OUT_EXPO,
                    }}
                    className="flex flex-col items-center gap-2 rounded-xl border border-white/15 bg-black/20 px-2 py-4 text-center backdrop-blur-md transition-colors duration-300 hover:bg-white/15"
                  >
                    <Icon
                      className="size-6 text-lime-300"
                      aria-hidden="true"
                    />
                    <span className="text-[10px] font-semibold leading-snug text-white sm:text-xs">
                      {item.title}
                    </span>
                  </motion.div>
                );
              })}
            </div>

            <div className="mt-5 flex items-center justify-center gap-2 text-xs text-white/75">
              <ShieldCheck
                className="size-4 text-lime-300"
                aria-hidden="true"
              />
              Fresh groceries. Trusted local stores.
            </div>
          </div>
        </motion.aside>

        {/* Form Container */}
        <motion.section
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, y: 24 }
          }
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.6,
            delay: prefersReducedMotion ? 0 : 0.12,
            ease: EASE_OUT_EXPO,
          }}
          className="flex items-center justify-center px-4 py-8 sm:px-6 lg:col-span-7 lg:px-4 lg:py-0"
        >
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.98 }
            }
            animate={{ opacity: 1, scale: 1 }}
            transition={{
              duration: 0.5,
              delay: prefersReducedMotion ? 0 : 0.2,
              ease: EASE_OUT_EXPO,
            }}
            className="w-full max-w-lg rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8"
          >
            {children}
          </motion.div>
        </motion.section>

      </div>
    </main>
  );
}
