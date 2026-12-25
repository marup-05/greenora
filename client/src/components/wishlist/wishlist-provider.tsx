"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { apiRequest, getErrorMessage } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import type { Product } from "@/lib/manager-types";
import { normalizeUserRole } from "@/lib/redirect";

interface WishlistApiResponse {
  wishlist: {
    customerId: string;
    items: Product[];
    totalItems: number;
    updatedAt: string | null;
  };
}

interface WishlistContextValue {
  items: Product[];
  totalItems: number;
  loading: boolean;
  error: string | null;
  isWishlisted: (productId: string) => boolean;
  isPending: (productId: string) => boolean;
  toggleWishlist: (product: Product) => void;
  removeFromWishlist: (productId: string) => void;
  refreshWishlist: () => void;
}

const EMPTY_ITEMS: Product[] = [];
const EMPTY_PENDING_IDS: string[] = [];

const WishlistContext = createContext<WishlistContextValue | null>(null);

/**
 * Applies the server's membership for a single product to the current list.
 * Other products are left untouched so concurrent mutations on different
 * products cannot clobber each other with out-of-order snapshots.
 */
function applyServerMembership(
  current: Product[],
  productId: string,
  serverItems: Product[] | undefined,
  fallbackProduct: Product,
  optimisticPresent: boolean,
): Product[] {
  let shouldBePresent = optimisticPresent;
  let resolvedProduct: Product | null = optimisticPresent
    ? fallbackProduct
    : null;

  if (Array.isArray(serverItems)) {
    const serverProduct = serverItems.find((item) => item._id === productId);
    shouldBePresent = Boolean(serverProduct);
    resolvedProduct = serverProduct ?? resolvedProduct;
  }

  if (!shouldBePresent || !resolvedProduct) {
    if (!current.some((item) => item._id === productId)) return current;
    return current.filter((item) => item._id !== productId);
  }

  const existingIndex = current.findIndex((item) => item._id === productId);
  if (existingIndex === -1) {
    return [resolvedProduct, ...current];
  }
  if (current[existingIndex] === resolvedProduct) return current;
  const next = current.slice();
  next[existingIndex] = resolvedProduct;
  return next;
}

function rollbackMembership(
  current: Product[],
  productId: string,
  previousProduct: Product | undefined,
  previousIndex: number,
): Product[] {
  if (!previousProduct) {
    if (!current.some((item) => item._id === productId)) return current;
    return current.filter((item) => item._id !== productId);
  }

  const existingIndex = current.findIndex((item) => item._id === productId);
  if (existingIndex !== -1) {
    if (current[existingIndex] === previousProduct) return current;
    const next = current.slice();
    next[existingIndex] = previousProduct;
    return next;
  }

  const next = current.slice();
  const insertAt =
    previousIndex < 0 ? 0 : Math.min(previousIndex, next.length);
  next.splice(insertAt, 0, previousProduct);
  return next;
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const role = session?.user
    ? normalizeUserRole((session.user as Record<string, unknown>).role)
    : null;
  const isCustomer = Boolean(userId) && role === "CUSTOMER";
  // Session-scoped key so state never leaks across accounts or re-logins.
  const ownerKey =
    isCustomer && userId
      ? `${userId}:${session?.session?.id ?? ""}`
      : null;

  const [wishlistState, setWishlistState] = useState<{
    ownerKey: string;
    items: Product[];
  }>({ ownerKey: "", items: EMPTY_ITEMS });
  const [loadedOwnerKey, setLoadedOwnerKey] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<{
    ownerKey: string;
    message: string;
  } | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [pendingState, setPendingState] = useState<{
    ownerKey: string;
    ids: string[];
  }>({ ownerKey: "", ids: EMPTY_PENDING_IDS });

  const items = useMemo(
    () =>
      ownerKey && wishlistState.ownerKey === ownerKey
        ? wishlistState.items
        : EMPTY_ITEMS,
    [ownerKey, wishlistState],
  );
  const error =
    ownerKey && errorState?.ownerKey === ownerKey
      ? errorState.message
      : null;
  const pendingIds =
    ownerKey && pendingState.ownerKey === ownerKey
      ? pendingState.ids
      : EMPTY_PENDING_IDS;

  const itemsRef = useRef<Product[]>(items);
  const activeOwnerKeyRef = useRef<string | null>(null);
  const previousOwnerKeyRef = useRef<string | null>(null);
  const pendingRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const markPending = useCallback(
    (productId: string, pending: boolean, expectedOwnerKey: string) => {
      if (pending) {
        pendingRef.current.add(productId);
      } else {
        pendingRef.current.delete(productId);
      }
      if (activeOwnerKeyRef.current !== expectedOwnerKey) return;
      setPendingState({
        ownerKey: expectedOwnerKey,
        ids: Array.from(pendingRef.current),
      });
    },
    [],
  );

  const commitItems = useCallback(
    (expectedOwnerKey: string, updater: (current: Product[]) => Product[]) => {
      if (activeOwnerKeyRef.current !== expectedOwnerKey) return;
      const next = updater(itemsRef.current);
      if (next === itemsRef.current) return;
      itemsRef.current = next;
      setWishlistState({ ownerKey: expectedOwnerKey, items: next });
    },
    [],
  );

  // Load the authoritative wishlist whenever the authenticated customer changes
  // or a manual refresh is requested.
  useEffect(() => {
    if (sessionPending) {
      return;
    }

    const expectedOwnerKey = ownerKey;
    activeOwnerKeyRef.current = expectedOwnerKey;

    if (previousOwnerKeyRef.current !== expectedOwnerKey) {
      previousOwnerKeyRef.current = expectedOwnerKey;
      pendingRef.current.clear();
    }

    if (!expectedOwnerKey) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    apiRequest<WishlistApiResponse>("/wishlist", {
      signal: controller.signal,
    })
      .then((data) => {
        if (
          !active ||
          activeOwnerKeyRef.current !== expectedOwnerKey
        ) {
          return;
        }
        const serverItems = Array.isArray(data?.wishlist?.items)
          ? data.wishlist.items
          : EMPTY_ITEMS;
        itemsRef.current = serverItems;
        setWishlistState({ ownerKey: expectedOwnerKey, items: serverItems });
        setLoadedOwnerKey(expectedOwnerKey);
        setErrorState(null);
      })
      .catch((requestError: unknown) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          return;
        }
        if (
          !active ||
          activeOwnerKeyRef.current !== expectedOwnerKey
        ) {
          return;
        }
        itemsRef.current = EMPTY_ITEMS;
        setWishlistState({
          ownerKey: expectedOwnerKey,
          items: EMPTY_ITEMS,
        });
        setLoadedOwnerKey(expectedOwnerKey);
        setErrorState({
          ownerKey: expectedOwnerKey,
          message: getErrorMessage(requestError),
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [sessionPending, ownerKey, refreshToken]);

  const loading =
    sessionPending ||
    (Boolean(ownerKey) && loadedOwnerKey !== ownerKey);

  const isWishlisted = useCallback(
    (productId: string) => items.some((item) => item._id === productId),
    [items],
  );

  const isPending = useCallback(
    (productId: string) => pendingIds.includes(productId),
    [pendingIds],
  );

  const toggleWishlist = useCallback(
    (product: Product) => {
      if (sessionPending || (isCustomer && loadedOwnerKey !== ownerKey)) return;

      if (!userId) {
        toast.error(
          "Please sign in as a customer to save items to your wishlist.",
        );
        return;
      }

      if (!isCustomer || !ownerKey) {
        toast.error("Only customer accounts can use the wishlist.");
        return;
      }

      const productId = product._id;
      if (pendingRef.current.has(productId)) return;

      const expectedOwnerKey = ownerKey;
      const previousItems = itemsRef.current;
      const previousIndex = previousItems.findIndex(
        (item) => item._id === productId,
      );
      const previousProduct =
        previousIndex === -1 ? undefined : previousItems[previousIndex];
      const existing = previousIndex !== -1;
      const nextItems = existing
        ? previousItems.filter((item) => item._id !== productId)
        : [product, ...previousItems.filter((item) => item._id !== productId)];

      markPending(productId, true, expectedOwnerKey);
      itemsRef.current = nextItems;
      setWishlistState({ ownerKey: expectedOwnerKey, items: nextItems });

      const request = existing
        ? apiRequest<WishlistApiResponse>(
            `/wishlist/items/${encodeURIComponent(productId)}`,
            { method: "DELETE" },
          )
        : apiRequest<WishlistApiResponse>("/wishlist/items", {
            method: "POST",
            body: { productId },
          });

      void request
        .then((data) => {
          if (activeOwnerKeyRef.current !== expectedOwnerKey) return;
          const serverItems = Array.isArray(data?.wishlist?.items)
            ? data.wishlist.items
            : undefined;
          commitItems(expectedOwnerKey, (current) =>
            applyServerMembership(
              current,
              productId,
              serverItems,
              product,
              !existing,
            ),
          );
          setLoadedOwnerKey(expectedOwnerKey);
          setErrorState(null);
          toast.success(
            existing
              ? `${product.name} removed from your wishlist.`
              : `${product.name} added to your wishlist.`,
          );
        })
        .catch((requestError: unknown) => {
          if (activeOwnerKeyRef.current !== expectedOwnerKey) return;
          commitItems(expectedOwnerKey, (current) =>
            rollbackMembership(
              current,
              productId,
              previousProduct,
              previousIndex,
            ),
          );
          toast.error(getErrorMessage(requestError));
        })
        .finally(() => {
          if (activeOwnerKeyRef.current === expectedOwnerKey) {
            markPending(productId, false, expectedOwnerKey);
          }
        });
    },
    [
      sessionPending,
      isCustomer,
      loadedOwnerKey,
      ownerKey,
      userId,
      markPending,
      commitItems,
    ],
  );

  const removeFromWishlist = useCallback(
    (productId: string) => {
      if (sessionPending || (isCustomer && loadedOwnerKey !== ownerKey)) return;

      if (!userId) {
        toast.error("Please sign in as a customer to manage your wishlist.");
        return;
      }

      if (!isCustomer || !ownerKey) {
        toast.error("Only customer accounts can use the wishlist.");
        return;
      }

      if (pendingRef.current.has(productId)) return;

      const expectedOwnerKey = ownerKey;
      const previousItems = itemsRef.current;
      const previousIndex = previousItems.findIndex(
        (item) => item._id === productId,
      );
      const previousProduct =
        previousIndex === -1 ? undefined : previousItems[previousIndex];
      if (!previousProduct) return;

      const nextItems = previousItems.filter(
        (item) => item._id !== productId,
      );

      markPending(productId, true, expectedOwnerKey);
      itemsRef.current = nextItems;
      setWishlistState({ ownerKey: expectedOwnerKey, items: nextItems });

      void apiRequest<WishlistApiResponse>(
        `/wishlist/items/${encodeURIComponent(productId)}`,
        { method: "DELETE" },
      )
        .then((data) => {
          if (activeOwnerKeyRef.current !== expectedOwnerKey) return;
          const serverItems = Array.isArray(data?.wishlist?.items)
            ? data.wishlist.items
            : undefined;
          commitItems(expectedOwnerKey, (current) =>
            applyServerMembership(
              current,
              productId,
              serverItems,
              previousProduct,
              false,
            ),
          );
          setLoadedOwnerKey(expectedOwnerKey);
          setErrorState(null);
          toast.success(`${previousProduct.name} removed from your wishlist.`);
        })
        .catch((requestError: unknown) => {
          if (activeOwnerKeyRef.current !== expectedOwnerKey) return;
          commitItems(expectedOwnerKey, (current) =>
            rollbackMembership(
              current,
              productId,
              previousProduct,
              previousIndex,
            ),
          );
          toast.error(getErrorMessage(requestError));
        })
        .finally(() => {
          if (activeOwnerKeyRef.current === expectedOwnerKey) {
            markPending(productId, false, expectedOwnerKey);
          }
        });
    },
    [
      sessionPending,
      isCustomer,
      loadedOwnerKey,
      ownerKey,
      userId,
      markPending,
      commitItems,
    ],
  );

  const refreshWishlist = useCallback(() => {
    if (!isCustomer || !ownerKey) return;
    setLoadedOwnerKey(null);
    setErrorState(null);
    setRefreshToken((token) => token + 1);
  }, [isCustomer, ownerKey]);

  const value = useMemo<WishlistContextValue>(
    () => ({
      items,
      totalItems: items.length,
      loading,
      error,
      isWishlisted,
      isPending,
      toggleWishlist,
      removeFromWishlist,
      refreshWishlist,
    }),
    [
      items,
      loading,
      error,
      isWishlisted,
      isPending,
      toggleWishlist,
      removeFromWishlist,
      refreshWishlist,
    ],
  );

  return (
    <WishlistContext.Provider value={value}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist(): WishlistContextValue {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return context;
}
