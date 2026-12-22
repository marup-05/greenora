"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import type { Product } from "@/lib/manager-types";

export interface CartItem {
  productId: string;
  name: string;
  imageUrl: string;
  categoryName: string;
  unit: string;
  price: number;
  discountPercent: number;
  effectivePrice: number;
  stock: number;
  storeId: string | null;
  storeName: string | null;
  quantity: number;
}

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  subtotal: number;
  regularSubtotal: number;
  discountTotal: number;
  getItemQuantity: (productId: string) => number;
  addItem: (product: Product, quantity?: number) => boolean;
  updateQuantity: (productId: string, nextQuantity: number) => void;
  incrementItem: (productId: string) => void;
  decrementItem: (productId: string) => void;
  removeItem: (productId: string) => void;
  clearCart: (options?: { silent?: boolean }) => void;
}

const STORAGE_KEY_PREFIX = "greenora_cart_v2_";
const EMPTY_ITEMS: CartItem[] = [];

const listeners = new Set<() => void>();
const cacheByKey = new Map<string, { raw: string | null; items: CartItem[] }>();

function getStorageKey(userId: string | null | undefined, isPending: boolean): string | null {
  if (isPending) {
    return null;
  }
  const normalized = typeof userId === "string" ? userId.trim() : "";
  return normalized
    ? `${STORAGE_KEY_PREFIX}user_${normalized}`
    : `${STORAGE_KEY_PREFIX}guest`;
}

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribeForKey(storageKey: string | null, listener: () => void) {
  listeners.add(listener);

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null) {
      cacheByKey.clear();
      notifyListeners();
    } else if (storageKey && event.key === storageKey) {
      cacheByKey.delete(storageKey);
      notifyListeners();
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }

  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function isValidCartItem(value: unknown): value is CartItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.productId === "string" &&
    typeof item.name === "string" &&
    typeof item.imageUrl === "string" &&
    typeof item.unit === "string" &&
    typeof item.price === "number" &&
    Number.isFinite(item.price) &&
    typeof item.effectivePrice === "number" &&
    Number.isFinite(item.effectivePrice) &&
    typeof item.stock === "number" &&
    Number.isFinite(item.stock) &&
    typeof item.quantity === "number" &&
    Number.isInteger(item.quantity) &&
    item.quantity > 0
  );
}

function getSnapshotForKey(storageKey: string | null): CartItem[] {
  if (typeof window === "undefined" || !storageKey) {
    return EMPTY_ITEMS;
  }

  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(storageKey);
  } catch {
    return cacheByKey.get(storageKey)?.items ?? EMPTY_ITEMS;
  }

  const cached = cacheByKey.get(storageKey);
  if (cached && cached.raw === raw) {
    return cached.items;
  }

  let items: CartItem[] = EMPTY_ITEMS;
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        items = parsed.filter(isValidCartItem);
      }
    } catch {
      items = EMPTY_ITEMS;
    }
  }

  cacheByKey.set(storageKey, { raw, items });
  return items;
}

function getServerSnapshot(): CartItem[] {
  return EMPTY_ITEMS;
}

function writeCartForKey(storageKey: string | null, nextItems: CartItem[]) {
  if (!storageKey) {
    return;
  }

  const serialized = JSON.stringify(nextItems);
  cacheByKey.set(storageKey, { raw: serialized, items: nextItems });

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(storageKey, serialized);
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  notifyListeners();
}

function toCartItem(product: Product, quantity: number): CartItem {
  const categoryName =
    product.category?.name ??
    (typeof product.categoryId === "object" && product.categoryId
      ? product.categoryId.name
      : "Uncategorized");

  const storeId =
    typeof product.storeId === "string"
      ? product.storeId
      : (product.storeId?._id ?? product.store?._id ?? null);

  const storeName =
    product.store?.name ??
    (typeof product.storeId === "object" && product.storeId
      ? product.storeId.name
      : null);

  const effectivePrice =
    product.discountPercent > 0 ? product.effectivePrice : product.price;

  return {
    productId: product._id,
    name: product.name,
    imageUrl: product.imageUrl,
    categoryName,
    unit: product.unit,
    price: product.price,
    discountPercent: product.discountPercent ?? 0,
    effectivePrice,
    stock: Math.max(0, Math.floor(product.stock)),
    storeId,
    storeName,
    quantity,
  };
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { data: session, isPending } = authClient.useSession();
  const storageKey = getStorageKey(session?.user?.id, isPending);

  const subscribe = useCallback(
    (listener: () => void) => subscribeForKey(storageKey, listener),
    [storageKey],
  );
  const getSnapshot = useCallback(
    () => getSnapshotForKey(storageKey),
    [storageKey],
  );

  const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const getItemQuantity = useCallback(
    (productId: string) =>
      items.find((item) => item.productId === productId)?.quantity ?? 0,
    [items],
  );

  const addItem = useCallback(
    (product: Product, quantity = 1): boolean => {
      if (!storageKey) {
        return false;
      }

      const safeStock = Math.max(0, Math.floor(product.stock));
      const safeQty = Math.max(1, Math.floor(quantity));

      if (safeStock <= 0) {
        toast.error(`${product.name} is currently out of stock.`);
        return false;
      }

      const current = getSnapshotForKey(storageKey);
      const existingIndex = current.findIndex(
        (item) => item.productId === product._id,
      );

      if (existingIndex === -1) {
        const clampedQty = Math.min(safeQty, safeStock);
        writeCartForKey(storageKey, [...current, toCartItem(product, clampedQty)]);

        if (clampedQty < safeQty) {
          toast.warning(
            `Added ${clampedQty} ${product.unit} of ${product.name} (max available stock).`,
          );
        } else {
          toast.success(`Added ${product.name} to your cart.`);
        }
        return true;
      }

      const existing = current[existingIndex];
      if (existing.quantity >= safeStock) {
        toast.warning(
          `Maximum available stock (${safeStock}) reached for ${product.name}.`,
        );
        return false;
      }

      const nextQuantity = Math.min(existing.quantity + safeQty, safeStock);
      const updated = [...current];
      updated[existingIndex] = toCartItem(product, nextQuantity);
      writeCartForKey(storageKey, updated);

      if (existing.quantity + safeQty > safeStock) {
        toast.warning(
          `Updated ${product.name} to max available stock (${safeStock}).`,
        );
      } else {
        toast.success(`Added ${product.name} to your cart.`);
      }
      return true;
    },
    [storageKey],
  );

  const updateQuantity = useCallback(
    (productId: string, nextQuantity: number) => {
      if (!storageKey) return;

      const current = getSnapshotForKey(storageKey);
      const index = current.findIndex((item) => item.productId === productId);
      if (index === -1) return;

      const target = current[index];
      const safeQty = Math.floor(nextQuantity);

      if (safeQty <= 0) {
        writeCartForKey(
          storageKey,
          current.filter((item) => item.productId !== productId),
        );
        toast.success(`Removed ${target.name} from your cart.`);
        return;
      }

      if (safeQty > target.stock) {
        toast.warning(
          `Only ${target.stock} available in stock for ${target.name}.`,
        );
        if (target.quantity === target.stock) return;
        const clamped = [...current];
        clamped[index] = { ...target, quantity: target.stock };
        writeCartForKey(storageKey, clamped);
        return;
      }

      const updated = [...current];
      updated[index] = { ...target, quantity: safeQty };
      writeCartForKey(storageKey, updated);
    },
    [storageKey],
  );

  const incrementItem = useCallback(
    (productId: string) => {
      const target = getSnapshotForKey(storageKey).find(
        (item) => item.productId === productId,
      );
      if (!target) return;
      updateQuantity(productId, target.quantity + 1);
    },
    [storageKey, updateQuantity],
  );

  const decrementItem = useCallback(
    (productId: string) => {
      const target = getSnapshotForKey(storageKey).find(
        (item) => item.productId === productId,
      );
      if (!target) return;
      updateQuantity(productId, target.quantity - 1);
    },
    [storageKey, updateQuantity],
  );

  const removeItem = useCallback(
    (productId: string) => {
      if (!storageKey) return;
      const current = getSnapshotForKey(storageKey);
      const target = current.find((item) => item.productId === productId);
      if (!target) return;
      writeCartForKey(
        storageKey,
        current.filter((item) => item.productId !== productId),
      );
      toast.success(`Removed ${target.name} from your cart.`);
    },
    [storageKey],
  );

  const clearCart = useCallback(
    (options?: { silent?: boolean }) => {
      if (!storageKey || getSnapshotForKey(storageKey).length === 0) return;
      writeCartForKey(storageKey, []);
      if (!options?.silent) {
        toast.success("Cart cleared.");
      }
    },
    [storageKey],
  );

  const totals = useMemo(() => {
    let totalItems = 0;
    let subtotal = 0;
    let regularSubtotal = 0;

    for (const item of items) {
      totalItems += item.quantity;
      subtotal += item.effectivePrice * item.quantity;
      regularSubtotal += item.price * item.quantity;
    }

    subtotal = Math.round(subtotal * 100) / 100;
    regularSubtotal = Math.round(regularSubtotal * 100) / 100;
    const discountTotal =
      Math.round(Math.max(0, regularSubtotal - subtotal) * 100) / 100;

    return { totalItems, subtotal, regularSubtotal, discountTotal };
  }, [items]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      totalItems: totals.totalItems,
      subtotal: totals.subtotal,
      regularSubtotal: totals.regularSubtotal,
      discountTotal: totals.discountTotal,
      getItemQuantity,
      addItem,
      updateQuantity,
      incrementItem,
      decrementItem,
      removeItem,
      clearCart,
    }),
    [
      items,
      totals,
      getItemQuantity,
      addItem,
      updateQuantity,
      incrementItem,
      decrementItem,
      removeItem,
      clearCart,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
