
"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ChevronDown,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  ShoppingCart,
  User as UserIcon,
  X,
} from "lucide-react";
import { GreenoraLogo } from "@/components/brand/greenora-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type NavbarUserRole = "CUSTOMER" | "MANAGER" | "ADMIN";

export interface NavbarUser {
  id: string;
  name: string;
  email: string;
  role: NavbarUserRole;
  image?: string | null;
}

export interface NavbarProps {
  user?: NavbarUser | null;
  cartCount?: number;
  wishlistCount?: number;
  onLogout?: () => void | Promise<void>;
}

const ROLE_DASHBOARD_MAP: Record<
  NavbarUserRole,
  { href: string; label: string }
> = {
  CUSTOMER: { href: "/dashboard", label: "Dashboard" },
  MANAGER: { href: "/manager", label: "Manager Dashboard" },
  ADMIN: { href: "/admin", label: "Admin Dashboard" },
};

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop" },
] as const;

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

function NavCountBadge({ count }: { count: number }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {count > 0 ? (
        <motion.span
          key={count}
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.6 }
          }
          animate={
            prefersReducedMotion
              ? { opacity: 1 }
              : { opacity: 1, scale: [1, 1.15, 1] }
          }
          exit={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.6 }
          }
          transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
          className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-none text-primary-foreground tabular-nums"
        >
          {count > 99 ? "99+" : count}
        </motion.span>
      ) : null}
    </AnimatePresence>
  );
}

function UserAvatar({
  user,
  className,
}: {
  user: NavbarUser;
  className?: string;
}) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  const initials = user.name
    ? user.name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join("")
    : "U";

  const showImage = Boolean(user.image) && failedImageUrl !== user.image;

  return (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft text-xs font-semibold text-primary",
        className,
      )}
    >
      {initials}

      {showImage && user.image ? (
        <Image
          src={user.image}
          alt={`${user.name}'s profile`}
          width={80}
          height={80}
          unoptimized
          referrerPolicy="no-referrer"
          onError={() => setFailedImageUrl(user.image ?? null)}
          className="absolute inset-0 size-full rounded-full object-cover"
        />
      ) : null}
    </span>
  );
}

export function Navbar({
  user = null,
  cartCount = 0,
  wishlistCount = 0,
  onLogout,
}: NavbarProps) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const safeCartCount = Math.max(0, Math.floor(cartCount));
  const safeWishlistCount = Math.max(0, Math.floor(wishlistCount));
  const showCart = !user || user.role === "CUSTOMER";
  const showWishlist = !user || user.role === "CUSTOMER";
  const wishlistLabel = `Wishlist, ${safeWishlistCount} ${
    safeWishlistCount === 1 ? "item" : "items"
  } saved`;
  const dashboardTarget = user ? ROLE_DASHBOARD_MAP[user.role] : null;

  useEffect(() => {
    if (!profileOpen && !mobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setProfileOpen(false);
        setMobileOpen(false);
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      if (
        profileOpen &&
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setProfileOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [profileOpen, mobileOpen]);

  const isLinkActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleLogoutClick = async () => {
    setProfileOpen(false);
    setMobileOpen(false);

    if (onLogout) {
      await onLogout();
    }
  };

  return (
    <motion.header
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
      className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur-md"
    >
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="Greenora Home"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <GreenoraLogo />
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 md:flex"
        >
          {NAV_LINKS.map((item) => {
            const active = isLinkActive(item.href);

            return (
              <motion.div
                key={item.href}
                whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                transition={{ duration: 0.15 }}
              >
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative rounded-lg px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "bg-primary-soft text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              </motion.div>
            );
          })}

          {showWishlist ? (
            <motion.div
              className="hidden lg:block"
              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              transition={{ duration: 0.15 }}
            >
              <Link
                href="/wishlist"
                aria-current={
                  isLinkActive("/wishlist") ? "page" : undefined
                }
                aria-label={wishlistLabel}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isLinkActive("/wishlist")
                    ? "bg-primary-soft text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Heart className="size-4" aria-hidden="true" />
                Wishlist
                <NavCountBadge count={safeWishlistCount} />
              </Link>
            </motion.div>
          ) : null}

          {user && dashboardTarget ? (
            <motion.div
              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              transition={{ duration: 0.15 }}
            >
              <Link
                href={dashboardTarget.href}
                aria-current={
                  isLinkActive(dashboardTarget.href) ? "page" : undefined
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isLinkActive(dashboardTarget.href)
                    ? "bg-primary-soft text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <LayoutDashboard className="size-4" aria-hidden="true" />
                {dashboardTarget.label}
              </Link>
            </motion.div>
          ) : null}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />

          {showCart ? (
            <motion.div
              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
              transition={{ duration: 0.15 }}
            >
              <Link
                href="/cart"
                aria-current={isLinkActive("/cart") ? "page" : undefined}
                aria-label={`Shopping cart, ${safeCartCount} ${
                  safeCartCount === 1 ? "item" : "items"
                }`}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  buttonVariants({ variant: "ghost", size: "default" }),
                  "h-10 gap-2 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-primary-soft hover:text-primary",
                  isLinkActive("/cart")
                    ? "bg-primary-soft text-primary"
                    : "text-foreground",
                )}
              >
                <ShoppingCart className="size-4.5 shrink-0" aria-hidden="true" />
                <span>Cart</span>

                <AnimatePresence mode="popLayout" initial={false}>
                  {safeCartCount > 0 ? (
                    <motion.span
                      key={safeCartCount}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, scale: 0.6 }
                      }
                      animate={
                        prefersReducedMotion
                          ? { opacity: 1 }
                          : { opacity: 1, scale: [1, 1.15, 1] }
                      }
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, scale: 0.6 }
                      }
                      transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                      className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-none text-primary-foreground tabular-nums"
                    >
                      {safeCartCount > 99 ? "99+" : safeCartCount}
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              </Link>
            </motion.div>
          ) : null}

          <div className="hidden items-center gap-2 md:flex">
            {!user ? (
              <>
                <motion.div
                  whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                >
                  <Link
                    href="/login"
                    className={cn(
                      buttonVariants({ variant: "ghost", size: "default" }),
                      "h-10 px-4 text-sm font-medium text-foreground hover:bg-muted",
                    )}
                  >
                    Login
                  </Link>
                </motion.div>

                <motion.div
                  whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                >
                  <Link
                    href="/register"
                    className={cn(
                      buttonVariants({ variant: "default", size: "default" }),
                      "h-10 px-4 text-sm font-medium shadow-xs hover:bg-primary-hover",
                    )}
                  >
                    Register
                  </Link>
                </motion.div>
              </>
            ) : (
              <div className="relative" ref={profileMenuRef}>
                <motion.button
                  type="button"
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                  onClick={() => setProfileOpen((prev) => !prev)}
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                  aria-label="Open profile menu"
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-background pr-3 pl-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <UserAvatar user={user} className="size-7" />

                  <span className="max-w-28 truncate">{user.name}</span>

                  <ChevronDown
                    className={cn(
                      "size-4 text-muted-foreground transition-transform duration-150",
                      profileOpen && "rotate-180",
                    )}
                    aria-hidden="true"
                  />
                </motion.button>

                <AnimatePresence>
                  {profileOpen ? (
                    <motion.div
                      role="menu"
                      aria-label="User menu"
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: 6, scale: 0.97 }
                      }
                      animate={
                        prefersReducedMotion
                          ? { opacity: 1 }
                          : { opacity: 1, y: 0, scale: 1 }
                      }
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: 4, scale: 0.97 }
                      }
                      transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                      className="absolute right-0 mt-2 w-60 origin-top-right rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-md"
                    >
                      <div className="flex items-center gap-3 border-b border-border px-3 py-3">
                        <UserAvatar user={user} className="size-10" />

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {user.name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {user.email}
                          </p>
                          <span className="mt-1.5 inline-flex rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                            {user.role}
                          </span>
                        </div>
                      </div>

                      <div className="py-1">
                        {dashboardTarget ? (
                          <Link
                            role="menuitem"
                            href={dashboardTarget.href}
                            onClick={() => setProfileOpen(false)}
                            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <LayoutDashboard
                              className="size-4 text-muted-foreground"
                              aria-hidden="true"
                            />
                            {dashboardTarget.label}
                          </Link>
                        ) : null}

                        {showWishlist ? (
                          <Link
                            role="menuitem"
                            href="/wishlist"
                            onClick={() => setProfileOpen(false)}
                            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Heart
                              className="size-4 text-muted-foreground"
                              aria-hidden="true"
                            />
                            Wishlist
                            {safeWishlistCount > 0 ? (
                              <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-soft px-1.5 text-[11px] font-semibold text-primary tabular-nums">
                                {safeWishlistCount > 99
                                  ? "99+"
                                  : safeWishlistCount}
                              </span>
                            ) : null}
                          </Link>
                        ) : null}

                        <Link
                          role="menuitem"
                          href="/profile"
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <UserIcon
                            className="size-4 text-muted-foreground"
                            aria-hidden="true"
                          />
                          Profile
                        </Link>
                      </div>

                      <div className="border-t border-border pt-1">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleLogoutClick}
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <LogOut className="size-4" aria-hidden="true" />
                          Logout
                        </button>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            )}
          </div>

          <motion.button
            type="button"
            whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-menu"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "size-10 rounded-lg md:hidden",
            )}
          >
            {mobileOpen ? (
              <X className="size-5" aria-hidden="true" />
            ) : (
              <Menu className="size-5" aria-hidden="true" />
            )}
          </motion.button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {mobileOpen ? (
          <motion.div
            id="mobile-nav-menu"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, height: 0 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, height: "auto" }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, height: 0 }
            }
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            className="overflow-hidden border-t border-border bg-background md:hidden"
          >
            <nav
              aria-label="Mobile navigation"
              className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 sm:px-6"
            >
              {NAV_LINKS.map((item) => {
                const active = isLinkActive(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex h-11 items-center rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-primary-soft text-primary"
                        : "text-foreground hover:bg-muted",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}

              {showWishlist ? (
                <Link
                  href="/wishlist"
                  aria-current={
                    isLinkActive("/wishlist") ? "page" : undefined
                  }
                  aria-label={wishlistLabel}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isLinkActive("/wishlist")
                      ? "bg-primary-soft text-primary"
                      : "text-foreground hover:bg-muted",
                  )}
                >
                  <Heart className="size-4" aria-hidden="true" />
                  Wishlist
                  <NavCountBadge count={safeWishlistCount} />
                </Link>
              ) : null}

              {user && dashboardTarget ? (
                <>
                  <Link
                    href={dashboardTarget.href}
                    aria-current={
                      isLinkActive(dashboardTarget.href) ? "page" : undefined
                    }
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isLinkActive(dashboardTarget.href)
                        ? "bg-primary-soft text-primary"
                        : "text-foreground hover:bg-muted",
                    )}
                  >
                    <LayoutDashboard className="size-4" aria-hidden="true" />
                    {dashboardTarget.label}
                  </Link>

                  <Link
                    href="/profile"
                    aria-current={isLinkActive("/profile") ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isLinkActive("/profile")
                        ? "bg-primary-soft text-primary"
                        : "text-foreground hover:bg-muted",
                    )}
                  >
                    <UserIcon className="size-4" aria-hidden="true" />
                    Profile
                  </Link>
                </>
              ) : null}

              <div className="mt-3 border-t border-border pt-3">
                {!user ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <Link
                      href="/login"
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "default" }),
                        "h-11 w-full justify-center text-sm font-medium",
                      )}
                    >
                      Login
                    </Link>

                    <Link
                      href="/register"
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        buttonVariants({ variant: "default", size: "default" }),
                        "h-11 w-full justify-center text-sm font-medium hover:bg-primary-hover",
                      )}
                    >
                      Register
                    </Link>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-3 rounded-lg bg-surface px-3 py-3">
                      <UserAvatar user={user} className="size-10" />

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {user.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {user.email}
                        </p>
                      </div>

                      <span className="shrink-0 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                        {user.role}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleLogoutClick}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <LogOut className="size-4" aria-hidden="true" />
                      Logout
                    </button>
                  </div>
                )}
              </div>
            </nav>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.header>
  );
}
