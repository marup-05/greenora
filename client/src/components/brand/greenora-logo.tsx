"use client";

import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

interface GreenoraLogoProps {
  className?: string;
  showWordmark?: boolean;
  iconClassName?: string;
}

export function GreenoraLogo({
  className,
  showWordmark = true,
  iconClassName,
}: GreenoraLogoProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.span
      className={cn("inline-flex items-center gap-2.5 select-none", className)}
      whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
        className={cn("size-9 shrink-0", iconClassName)}
      >
        <rect width="36" height="36" rx="10" fill="#15803D" />
        {/* Fresh leaf & produce sprout */}
        <path
          d="M18 15.5C18 11.2 21.4 8 25.8 8C25.8 12.4 22.4 15.5 18 15.5Z"
          fill="#A3E635"
        />
        <path
          d="M18 15.5C15.1 15.5 12.8 13.2 12.8 10.3C15.7 10.3 18 12.6 18 15.5Z"
          fill="#FFFFFF"
          fillOpacity="0.92"
        />
        {/* Grocery basket body */}
        <path
          d="M8.5 17.5C8.5 16.67 9.17 16 10 16H26C26.83 16 27.5 16.67 27.5 17.5V18.2C27.5 18.8 27.15 19.35 26.6 19.6L25.25 25.8C24.95 27.08 23.81 28 22.5 28H13.5C12.19 28 11.05 27.08 10.75 25.8L9.4 19.6C8.85 19.35 8.5 18.8 8.5 18.2V17.5Z"
          fill="#FFFFFF"
        />
        {/* Basket weave detail */}
        <path
          d="M14.5 20.5V24.5M18 20.5V24.5M21.5 20.5V24.5"
          stroke="#15803D"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>

      {showWordmark ? (
        <span className="text-xl font-bold tracking-tight text-foreground">
          Green<span className="text-primary">ora</span>
        </span>
      ) : null}
    </motion.span>
  );
}
