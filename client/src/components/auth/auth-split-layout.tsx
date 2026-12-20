
"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Leaf, ShieldCheck, Store, Truck } from "lucide-react";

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
    description: "Curated daily harvests from trusted neighborhood grocers.",
  },
  {
    icon: Store,
    title: "Multi-Store Marketplace",
    description: "Shop across local stores in one unified cart experience.",
  },
  {
    icon: Truck,
    title: "Reliable Doorstep Delivery",
    description: "Real-time order tracking from pantry shelf to your door.",
  },
] as const;

export function AuthSplitLayout({
  badge,
  headline,
  subtitle,
  children,
}: AuthSplitLayoutProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-surface">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] w-full max-w-7xl grid-cols-1 items-stretch gap-0 px-0 lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-10">
        {/* Brand Panel */}
        <motion.aside
          initial={
            prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -24 }
          }
          animate={
            prefersReducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }
          }
          transition={{ duration: 0.65, ease: EASE_OUT_EXPO }}
          className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#14532D] via-[#15803D] to-[#166534] px-6 py-10 text-white sm:px-10 lg:col-span-5 lg:rounded-3xl lg:p-10 lg:shadow-lg"
        >
          {/* Ambient Background */}
          <motion.div
            aria-hidden="true"
            animate={
              prefersReducedMotion
                ? undefined
                : { scale: [1, 1.06, 1], opacity: [0.18, 0.26, 0.18] }
            }
            transition={{
              duration: 7,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            className="pointer-events-none absolute -top-20 -right-20 size-72 rounded-full bg-[#A3E635] blur-3xl"
          />

          <motion.div
            aria-hidden="true"
            animate={
              prefersReducedMotion
                ? undefined
                : { scale: [1, 1.08, 1], opacity: [0.12, 0.2, 0.12] }
            }
            transition={{
              duration: 9,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 1,
            }}
            className="pointer-events-none absolute -bottom-24 -left-16 size-64 rounded-full bg-emerald-300 blur-3xl"
          />

          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: prefersReducedMotion ? 0 : 0.12 }}
            className="relative z-10"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold tracking-wide text-[#ECFCCB] uppercase backdrop-blur-xs">
              <Leaf className="size-3.5 text-[#A3E635]" aria-hidden="true" />
              {badge}
            </span>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-4xl lg:leading-[1.15]">
              {headline}
            </h1>

            <p className="mt-3 max-w-md text-sm leading-relaxed text-emerald-100/90 sm:text-base">
              {subtitle}
            </p>
          </motion.div>

          <div className="relative z-10 mt-8 hidden space-y-4 lg:block">
            {HIGHLIGHTS.map((item, idx) => {
              const Icon = item.icon;

              return (
                <motion.div
                  key={item.title}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: 14 }
                  }
                  animate={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: 1, y: 0 }
                  }
                  transition={{
                    duration: 0.5,
                    delay: prefersReducedMotion ? 0 : 0.25 + idx * 0.12,
                    ease: EASE_OUT_EXPO,
                  }}
                  whileHover={
                    prefersReducedMotion ? undefined : { x: 5 }
                  }
                  className="flex items-start gap-3.5 rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs"
                >
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#A3E635]/20 text-[#A3E635]">
                    <Icon className="size-4.5" aria-hidden="true" />
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-white">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-emerald-100/80">
                      {item.description}
                    </p>
                  </div>
                </motion.div>
              );
            })}

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: prefersReducedMotion ? 0 : 0.65 }}
              className="flex items-center gap-2 pt-2 text-xs text-emerald-100/75"
            >
              <ShieldCheck
                className="size-4 text-[#A3E635]"
                aria-hidden="true"
              />
              <span>Protected sessions &amp; role-verified store access</span>
            </motion.div>
          </div>
        </motion.aside>

        {/* Form Container */}
        <motion.section
          initial={
            prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }
          }
          animate={
            prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
          }
          transition={{
            duration: 0.6,
            delay: prefersReducedMotion ? 0 : 0.12,             
            ease: EASE_OUT_EXPO,
          }}        
          className="flex items-center justify-center px-4 py-8 sm:px-6 lg:col-span-7 lg:px-4 lg:py-0"
        >
          <motion.div
            initial={
              prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }
            }
            animate={
              prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }
            }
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
