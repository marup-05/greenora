"use client";

import { motion, useReducedMotion } from "motion/react";
import { Heart } from "lucide-react";
import { useWishlist } from "@/components/wishlist/wishlist-provider";
import type { Product } from "@/lib/manager-types";
import { cn } from "@/lib/utils";

interface WishlistButtonProps {
  product: Product;
  variant?: "icon" | "button";
  className?: string;
}

export function WishlistButton({
  product,
  variant = "icon",
  className,
}: WishlistButtonProps) {
  const { isWishlisted, isPending, toggleWishlist, loading } = useWishlist();
  const prefersReducedMotion = useReducedMotion();

  const wishlisted = isWishlisted(product._id);
  const pending = isPending(product._id);
  const disabled = loading || pending;
  const isButton = variant === "button";
  const actionLabel = wishlisted
    ? `Remove ${product.name} from wishlist`
    : `Add ${product.name} to wishlist`;

  return (
    <motion.button
      type="button"
      aria-pressed={wishlisted}
      aria-label={actionLabel}
      aria-busy={pending || undefined}
      title={loading ? "Loading wishlist..." : actionLabel}
      disabled={disabled}
      onClick={() => toggleWishlist(product)}
      whileHover={
        prefersReducedMotion || disabled
          ? undefined
          : { scale: isButton ? 1.02 : 1.08 }
      }
      whileTap={
        prefersReducedMotion || disabled ? undefined : { scale: 0.9 }
      }
      transition={{ duration: 0.14 }}
      className={cn(
        "group/wishlist inline-flex shrink-0 items-center justify-center transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
        isButton
          ? "h-9.5 gap-2 rounded-lg border px-4 text-sm font-semibold shadow-xs"
          : "size-8.5 rounded-full border shadow-sm backdrop-blur-sm",
        wishlisted
          ? isButton
            ? "border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/15"
            : "border-destructive/40 bg-card/95 text-destructive hover:border-destructive/60 hover:bg-card"
          : isButton
            ? "border-border bg-background text-foreground hover:border-destructive/35 hover:bg-destructive/5 hover:text-destructive"
            : "border-border/70 bg-background/90 text-foreground hover:border-destructive/40 hover:bg-background hover:text-destructive",
        className,
      )}
    >
      <Heart
        className={cn(
          "size-4 transition-transform duration-200",
          wishlisted && "scale-110 fill-current",
          !disabled && "group-hover/wishlist:scale-110",
        )}
        aria-hidden="true"
      />
      {isButton ? (
        <span>{wishlisted ? "In Wishlist" : "Add to Wishlist"}</span>
      ) : null}
    </motion.button>
  );
}
