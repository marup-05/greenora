"use client";

import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

const STARS = [1, 2, 3, 4, 5] as const;

const STAR_SIZE = {
  xs: "size-3",
  sm: "size-3.5",
  md: "size-4",
  lg: "size-5",
} as const;

export function StarRating({
  value,
  size = "sm",
  className,
}: {
  value: number;
  size?: keyof typeof STAR_SIZE;
  className?: string;
}) {
  const safeValue = Number.isFinite(value)
    ? Math.min(5, Math.max(0, value))
    : 0;
  const fillWidth = `${(safeValue / 5) * 100}%`;

  return (
    <span
      role="img"
      aria-label={`${safeValue.toFixed(1)} out of 5 stars`}
      className={cn("relative inline-flex shrink-0 items-center", className)}
    >
      <span className="flex items-center gap-0.5 text-muted-foreground/30">
        {STARS.map((star) => (
          <Star
            key={star}
            className={cn(STAR_SIZE[size], "shrink-0 fill-current")}
            aria-hidden="true"
          />
        ))}
      </span>
      <span
        className="pointer-events-none absolute inset-y-0 left-0 flex items-center overflow-hidden"
        style={{ width: fillWidth }}
        aria-hidden="true"
      >
        <span className="flex w-max items-center gap-0.5 text-amber-500">
          {STARS.map((star) => (
            <Star
              key={star}
              className={cn(STAR_SIZE[size], "shrink-0 fill-current")}
              aria-hidden="true"
            />
          ))}
        </span>
      </span>
    </span>
  );
}
