"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import {
  Boxes,
  ClipboardList,
  LayoutDashboard,
  Leaf,
  Package,
  Store,
  UserRound,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import {
  getRoleHome,
  normalizeUserRole,
} from "@/lib/redirect";
import { cn } from "@/lib/utils";
import { Skeleton } from "./manager-ui";

const NAV_ITEMS = [
  { href: "/manager", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/manager/store", label: "My Store", icon: Store, exact: false },
  { href: "/manager/products/new", label: "Add Products", icon: Package, exact: true },
  { href: "/manager/inventory", label: "Inventory", icon: Boxes, exact: false },
  { href: "/manager/orders", label: "Manage Orders", icon: ClipboardList, exact: false },
  { href: "/manager/profile", label: "Manager Profile", icon: UserRound, exact: false },
] as const;

function isNavActive(pathname: string, href: string, exact: boolean): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function GateSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <div className="hidden space-y-3 lg:block">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-4 w-80 max-w-full" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
          </div>
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export function ManagerShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const { data: session, isPending } = authClient.useSession();
  const [profileOverride, setProfileOverride] = useState<{
    name: string;
    image: string | null;
  } | null>(null);

  useEffect(() => {
    const handleProfileUpdated = (event: Event) => {
      const detail = (
        event as CustomEvent<{ name?: unknown; image?: unknown }>
      ).detail;
      if (typeof detail?.name !== "string") return;
      setProfileOverride({
        name: detail.name,
        image: typeof detail.image === "string" ? detail.image : null,
      });
    };

    window.addEventListener(
      "greenora:manager-profile-updated",
      handleProfileUpdated,
    );
    return () => {
      window.removeEventListener(
        "greenora:manager-profile-updated",
        handleProfileUpdated,
      );
    };
  }, []);

  const role = session?.user
    ? normalizeUserRole(
        (session.user as Record<string, unknown>).role,
      )
    : null;

  useEffect(() => {
    if (isPending) return;

    if (!session?.user) {
      const redirect = pathname && pathname !== "/" ? pathname : "/manager";
      router.replace(`/login?redirect=${encodeURIComponent(redirect)}`);
      return;
    }

    if (role !== "MANAGER") {
      router.replace(getRoleHome(role ?? "CUSTOMER"));
    }
  }, [isPending, session, role, pathname, router]);

  const user = useMemo(() => {
    if (!session?.user) return null;
    const raw = session.user as Record<string, unknown>;
    const displayName = profileOverride?.name ?? session.user.name;
    const displayImage = profileOverride
      ? profileOverride.image
      : (session.user.image ?? null);

    return {
      name: displayName,
      email: session.user.email,
      image: displayImage,
      initials: displayName
        ? displayName
            .split(" ")
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0]?.toUpperCase())
            .join("")
        : "M",
      storeId: typeof raw.storeId === "string" ? raw.storeId : null,
    };
  }, [session, profileOverride]);

  if (isPending || !session?.user || role !== "MANAGER" || !user) {
    return <GateSkeleton />;
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-surface">
      <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
        <div className="grid gap-6 lg:grid-cols-[232px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-4">
              <div className="rounded-2xl border border-border bg-card p-3 shadow-sm">
                <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  Store Manager
                </p>
                <nav aria-label="Manager dashboard" className="space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = isNavActive(
                      pathname,
                      item.href,
                      item.exact,
                    );

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          active
                            ? "bg-primary-soft text-primary"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
              </div>

              <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft text-xs font-bold text-primary">
                    {user.initials}
                    {user.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.image}
                        alt=""
                        className="absolute inset-0 size-full object-cover"
                      />
                    ) : null}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {user.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {user.email}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-primary-soft px-3 py-2 text-xs font-medium text-primary">
                  <Leaf className="size-3.5" aria-hidden="true" />
                  {user.storeId
                    ? "Store assigned"
                    : "Waiting for store assignment"}
                </div>
              </div>
            </div>
          </aside>

          <div className="min-w-0">
            <nav
              aria-label="Manager dashboard mobile"
              className="mb-4 flex gap-1.5 overflow-x-auto rounded-2xl border border-border bg-card p-1.5 shadow-sm lg:hidden"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(pathname, item.href, item.exact);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-primary-soft text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <motion.main
              key={pathname}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 10 }
              }
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="min-w-0"
            >
              {children}
            </motion.main>
          </div>
        </div>
      </div>
    </div>
  );
}
