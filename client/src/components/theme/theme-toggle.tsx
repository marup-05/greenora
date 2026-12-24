"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme/theme-provider";
import { cn } from "@/lib/utils";

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggleTheme}
      className={cn(
        "group relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border border-border bg-surface p-1 shadow-inner transition-colors duration-300 hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        isDark && "border-primary/45 bg-primary-soft",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="relative flex size-full items-center justify-between px-0.5"
      >
        <Sun
          className={cn(
            "size-3.5 transition-colors duration-300",
            isDark ? "text-muted-foreground/60" : "text-amber-500",
          )}
        />
        <Moon
          className={cn(
            "size-3.5 transition-colors duration-300",
            isDark ? "text-primary" : "text-muted-foreground/60",
          )}
        />
      </span>

      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{ x: isDark ? 24 : 0 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { type: "spring", stiffness: 520, damping: 34, mass: 0.6 }
        }
        className={cn(
          "pointer-events-none absolute top-1 left-1 flex size-6 items-center justify-center rounded-full bg-card shadow-md ring-1 ring-border/70",
          isDark && "shadow-[0_0_14px_-2px_var(--primary)] ring-primary/40",
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={isDark ? "moon" : "sun"}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, rotate: -70, scale: 0.55 }
            }
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, rotate: 70, scale: 0.55 }
            }
            transition={{
              duration: prefersReducedMotion ? 0 : 0.16,
              ease: [0.22, 1, 0.36, 1],
            }}
            className={cn(
              "flex items-center justify-center",
              isDark ? "text-primary" : "text-amber-500",
            )}
          >
            {isDark ? (
              <Moon className="size-3.5" aria-hidden="true" />
            ) : (
              <Sun className="size-3.5" aria-hidden="true" />
            )}
          </motion.span>
        </AnimatePresence>
      </motion.span>
    </button>
  );
}
