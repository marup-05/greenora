"use client";

import { useRef } from "react";
import Image from "next/image";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import {
  BadgePercent,
  Leaf,
  ShieldCheck,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface FeaturePanel {
  id: string;
  step: string;
  eyebrow: string;
  title: string;
  description: string;
  highlight: string;
  image: string;
  imageAlt: string;
  icon: LucideIcon;
}

const FEATURE_PANELS: readonly FeaturePanel[] = [
  {
    id: "fresh-quality",
    step: "01",
    eyebrow: "Carefully Sourced",
    title: "Fresh & Quality Products",
    description:
      "Every basket starts with crisp produce, pantry essentials, and daily staples sourced directly from active Greenora partner stores. Real-time stock visibility ensures what you pick is genuinely ready for your kitchen.",
    highlight: "Active local partner stores",
    image: "/images/why-choose/fresh-quality.jpg",
    imageAlt: "Freshly harvested organic fruits and vegetables in a woven basket",
    icon: Leaf,
  },
  {
    id: "affordable-prices",
    step: "02",
    eyebrow: "Everyday Value",
    title: "Affordable Prices",
    description:
      "Enjoy fair, transparent pricing across everyday groceries alongside rotating store discounts. Compare deals across multiple neighborhood grocers in one place without compromising on freshness.",
    highlight: "Transparent pricing & active deals",
    image: "/images/why-choose/affordable-prices.jpg",
    imageAlt: "Reusable canvas tote bags packed with affordable everyday grocery staples",
    icon: BadgePercent,
  },
  {
    id: "fast-delivery",
    step: "03",
    eyebrow: "Seamless Fulfillment",
    title: "Fast Home Delivery",
    description:
      "Shop across multiple stores in a single unified cart and spend less time running errands. Your groceries are prepared carefully and delivered swiftly right to your doorstep.",
    highlight: "One cart, doorstep convenience",
    image: "/images/why-choose/fast-home-delivery.jpg",
    imageAlt: "Fresh kraft paper grocery delivery bag waiting at a modern home doorstep",
    icon: Truck,
  },
  {
    id: "secure-payment",
    step: "04",
    eyebrow: "Shop With Confidence",
    title: "Secure Payment System",
    description:
      "Every order is backed by protected authentication, clear pricing breakdowns, and dependable checkout flows—giving you complete peace of mind from browsing to delivery.",
    highlight: "Protected account & order flow",
    image: "/images/why-choose/secure-payment.jpg",
    imageAlt: "Person completing a secure online grocery payment with smartphone and card",
    icon: ShieldCheck,
  },
] as const;

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function SplitFeaturePanel({
  panel,
  index,
}: {
  panel: FeaturePanel;
  index: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const Icon = panel.icon;
  const isReversed = index % 2 === 1;

  const { scrollYProgress } = useScroll({
    target: panelRef,
    offset: ["start end", "end start"],
  });

  const imageParallaxY = useTransform(scrollYProgress, [0, 1], [20, -20]);
  const smoothImageY = useSpring(imageParallaxY, {
    stiffness: 160,
    damping: 26,
    mass: 0.4,
  });

  return (
    <motion.article
      ref={panelRef}
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 32 }}
      whileInView={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.22 }}
      transition={{ duration: 0.55, ease: EASE }}
      className="grid items-center gap-7 lg:grid-cols-2 lg:gap-14"
    >
      {/* Image side */}
      <motion.div
        style={prefersReducedMotion ? undefined : { y: smoothImageY }}
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 38 }}
        whileInView={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.22 }}
        transition={{ duration: 0.6, delay: 0.05, ease: EASE }}
        className={cn(
          "relative overflow-hidden rounded-3xl border border-border/80 bg-surface shadow-sm",
          isReversed && "lg:order-2",
        )}
      >
        <div className="relative aspect-[4/3] w-full">
          <Image
            src={panel.image}
            alt={panel.imageAlt}
            fill
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="object-cover transition-transform duration-700 ease-out hover:scale-[1.03]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-transparent"
          />
          <span className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-slate-950/55 px-3 py-1 text-[11px] font-semibold tracking-[0.12em] text-white uppercase backdrop-blur-sm">
            {panel.step} / 04
          </span>
        </div>
      </motion.div>

      {/* Content side */}
      <motion.div
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 32 }}
        whileInView={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.22 }}
        transition={{ duration: 0.55, delay: 0.14, ease: EASE }}
        className={cn("flex flex-col", isReversed && "lg:order-1 lg:pr-4")}
      >
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-primary/15 bg-primary-soft px-3 py-1 text-[11px] font-semibold tracking-[0.12em] text-primary uppercase">
          <Icon className="size-3.5" aria-hidden="true" />
          {panel.eyebrow}
        </div>

        <h3 className="mt-4 font-heading text-2xl font-bold leading-tight tracking-[-0.025em] text-foreground sm:text-3xl lg:text-[34px]">
          {panel.title}
        </h3>

        <p className="mt-3.5 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          {panel.description}
        </p>

        <div className="mt-6 flex items-center gap-2.5 border-t border-border/70 pt-4">
          <span
            className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary"
            aria-hidden="true"
          >
            <Icon className="size-4" />
          </span>
          <span className="text-sm font-semibold text-foreground">
            {panel.highlight}
          </span>
        </div>
      </motion.div>
    </motion.article>
  );
}

export function WhyChooseSection() {
  const prefersReducedMotion = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start center", "end center"],
  });

  const progressScaleY = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <section
      ref={sectionRef}
      aria-labelledby="why-choose-heading"
      className="relative w-full border-t border-border bg-background py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
          whileInView={
            prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
          }
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.45, ease: EASE }}
          className="mx-auto mb-12 max-w-2xl text-center sm:mb-16 lg:mb-20"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/15 bg-primary-soft px-3.5 py-1 text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">
            <span
              className="size-1.5 rounded-full bg-primary"
              aria-hidden="true"
            />
            Why Choose Greenora
          </span>
          <h2
            id="why-choose-heading"
            className="mt-4 font-heading text-3xl font-bold tracking-[-0.025em] text-foreground sm:text-4xl lg:text-[42px] lg:leading-[1.12]"
          >
            Built for Smarter, Fresher Grocery Shopping
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
            From farm-fresh sourcing to dependable delivery, every detail of
            Greenora is designed to make your daily essentials effortless.
          </p>
        </motion.div>

        <div className="relative">
          {/* Subtle scroll-driven progress track on large screens */}
          {!prefersReducedMotion ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 left-1/2 hidden w-px -translate-x-1/2 bg-border/60 xl:block"
            >
              <motion.div
                style={{ scaleY: progressScaleY, transformOrigin: "top" }}
                className="h-full w-full bg-gradient-to-b from-primary via-primary to-brand-accent"
              />
            </div>
          ) : null}

          <div className="space-y-16 sm:space-y-20 lg:space-y-24">
            {FEATURE_PANELS.map((panel, index) => (
              <SplitFeaturePanel key={panel.id} panel={panel} index={index} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
