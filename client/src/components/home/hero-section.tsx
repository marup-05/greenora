
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface HeroSlide {
  id: string;
  image: string;
  alt: string;
  eyebrow: string;
  heading: string;
  description: string;
}

const HERO_SLIDES: readonly HeroSlide[] = [
  {
    id: "fresh-produce",
    image: "/images/hero/gro1.jpg",
    alt: "Freshly harvested organic vegetables and leafy greens",
    eyebrow: "Farm-Fresh Harvest",
    heading: "Crisp Organic Produce Delivered Daily",
    description:
      "Hand-picked greens, seasonal fruits, and local farm harvests sourced directly from trusted neighborhood stores.",
  },
  {
    id: "pantry-essentials",
    image: "/images/hero/gro2.jpg",
    alt: "Everyday grocery pantry staples and whole grains",
    eyebrow: "Smart Pantry",
    heading: "Everyday Staples From Local Grocers",
    description:
      "Stock your kitchen with wholesome grains, cooking oils, spices, and household essentials—all in one unified cart.",
  },
  {
    id: "artisan-bakery-dairy",
    image: "/images/hero/gro3.jpg",
    alt: "Freshly baked bread, dairy, and morning grocery favorites",
    eyebrow: "Morning Favorites",
    heading: "Artisan Bakery & Fresh Dairy Picks",
    description:
      "Start every morning right with warm loaves, farm-fresh milk, and curated breakfast essentials at fair prices.",
  },
  {
    id: "curated-bundles",
    image: "/images/hero/gro4.jpg",
    alt: "Colorful assortment of fresh groceries ready for checkout",
    eyebrow: "Multi-Store Convenience",
    heading: "Shop Multiple Stores in One Seamless Order",
    description:
      "Compare fresh inventory across local grocers, check out effortlessly, and get fast doorstep delivery.",
  },
] as const;

const AUTOPLAY_INTERVAL_MS = 3000;
const EASE_OUT_EXPO: [number, number, number, number] = [
  0.22, 1, 0.36, 1,
];

export function HeroSection() {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);

  // Automatic slide change every 3 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;

      setActiveIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, AUTOPLAY_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, []);

  const activeSlide = HERO_SLIDES[activeIndex];

  return (
    <section
      aria-label="Featured grocery highlights"
      aria-roledescription="carousel"
      className="relative w-full overflow-hidden bg-slate-950"
    >
      <div className="relative min-h-[460px] w-full sm:min-h-[520px] lg:min-h-[580px]">
        {/* Background Image - Fade Only */}
        <AnimatePresence mode="sync" initial={false}>
          <motion.div
            key={activeSlide.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0.15 : 0.75,
              ease: EASE_OUT_EXPO,
            }}
            className="absolute inset-0"
          >
            <Image
              src={activeSlide.image}
              alt={activeSlide.alt}
              fill
              priority={activeIndex === 0}
              sizes="100vw"
              className="object-cover object-center"
            />
          </motion.div>
        </AnimatePresence>

        {/* Readable Contrast Overlay */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/60 to-slate-950/25"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/65 to-transparent"
        />

        {/* Foreground Content */}
        <div className="relative z-10 mx-auto flex min-h-[460px] w-full max-w-7xl flex-col justify-center px-4 py-16 sm:min-h-[520px] sm:px-6 lg:min-h-[580px] lg:px-8">
          <div className="max-w-2xl">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeSlide.id}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 10 }
                }
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { opacity: 1, y: 0 }
                }
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: -6 }
                }
                transition={{
                  duration: prefersReducedMotion ? 0.15 : 0.45,
                  ease: EASE_OUT_EXPO,
                }}
                aria-live="polite"
              >
                <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-primary/90 px-3.5 py-1 text-xs font-semibold tracking-wide text-primary-foreground uppercase backdrop-blur-xs">
                  <span
                    className="size-1.5 rounded-full bg-brand-accent"
                    aria-hidden="true"
                  />
                  {activeSlide.eyebrow}
                </span>

                <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl lg:leading-[1.12]">
                  {activeSlide.heading}
                </h1>

                <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-200 sm:text-lg">
                  {activeSlide.description}
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-4">
                  <motion.div
                    whileHover={
                      prefersReducedMotion ? undefined : { scale: 1.02 }
                    }
                    whileTap={
                      prefersReducedMotion ? undefined : { scale: 0.98 }
                    }
                    transition={{ duration: 0.15 }}
                  >
                    <Link
                      href="/shop"
                      className={cn(
                        buttonVariants({ variant: "default", size: "lg" }),
                        "h-11 gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-md hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
                      )}
                    >
                      Shop Now
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  </motion.div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Manual Dot Indicators */}
        <div className="absolute inset-x-0 bottom-6 z-20 mx-auto flex w-full max-w-7xl items-center px-4 sm:px-6 lg:px-8">
          <div
            role="group"
            aria-label="Hero slide controls"
            className="flex items-center gap-2.5"
          >
            {HERO_SLIDES.map((slide, index) => {
              const isActive = index === activeIndex;

              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-label={`Go to slide ${index + 1} of ${HERO_SLIDES.length}: ${slide.eyebrow}`}
                  aria-pressed={isActive}
                  className={cn(
                    "h-2.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950",
                    isActive
                      ? "w-8 bg-brand-accent"
                      : "w-2.5 bg-white/50 hover:bg-white/85"
                  )}
                />
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
