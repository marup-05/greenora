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

interface CartApiResponse {
  cart: {
    customerId: string;
    items: CartItem[];
    totalItems: number;
    updatedAt: string | null;
  };
  groupedByStore: Array<{
    storeId: string;
    storeName: string;
    items: CartItem[];
    subtotal: number;
  }>;
  estimatedTotal: number;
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

const EMPTY_ITEMS: CartItem[] = [];

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const role = session?.user
    ? normalizeUserRole((session.user as Record<string, unknown>).role)
    : null;
  const isCustomer = Boolean(userId) && role === "CUSTOMER";

  const [cartState, setCartState] = useState<{
    ownerId: string;
    items: CartItem[];
  }>({ ownerId: "", items: EMPTY_ITEMS });

  const items = useMemo(
    () =>
      isCustomer && userId && cartState.ownerId === userId
        ? cartState.items
        : EMPTY_ITEMS,
    [isCustomer, userId, cartState],
  );
  const itemsRef = useRef<CartItem[]>(items);
  const activeUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Load authoritative cart from MongoDB whenever the authenticated customer changes.
  useEffect(() => {
    if (isPending) {
      return;
    }

    activeUserIdRef.current = isCustomer ? userId : null;

    if (!isCustomer || !userId) {
      return;
    }

    const controller = new AbortController();
    let active = true;
    const expectedUserId = userId;

    apiRequest<CartApiResponse>("/cart", { signal: controller.signal })
      .then((data) => {
        if (!active || activeUserIdRef.current !== expectedUserId) return;
        setCartState({
          ownerId: expectedUserId,
          items: Array.isArray(data?.cart?.items) ? data.cart.items : EMPTY_ITEMS,
        });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        if (!active || activeUserIdRef.current !== expectedUserId) return;
        setCartState({ ownerId: expectedUserId, items: EMPTY_ITEMS });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [isPending, isCustomer, userId]);

  const getItemQuantity = useCallback(
    (productId: string) =>
      items.find((item) => item.productId === productId)?.quantity ?? 0,
    [items],
  );

  const addItem = useCallback(
    (product: Product, quantity = 1): boolean => {
      if (isPending) {
        return false;
      }

      if (!userId) {
        toast.error("Please sign in as a customer to add items to your cart.");
        return false;
      }

      if (!isCustomer) {
        toast.error("Only customer accounts can add items to the cart.");
        return false;
      }

      const safeStock = Math.max(0, Math.floor(product.stock));
      const safeQty = Math.max(1, Math.floor(quantity));

      if (safeStock <= 0) {
        toast.error(`${product.name} is currently out of stock.`);
        return false;
      }

      const existing = itemsRef.current.find(
        (item) => item.productId === product._id,
      );
      const currentQty = existing?.quantity ?? 0;

      if (currentQty >= safeStock) {
        toast.warning(
          `Maximum available stock (${safeStock}) reached for ${product.name}.`,
        );
        return false;
      }

      const clampedQty = Math.min(safeQty, safeStock - currentQty);
      const expectedUserId = userId;

      void apiRequest<CartApiResponse>("/cart/items", {
        method: "POST",
        body: { productId: product._id, quantity: clampedQty },
      })
        .then((data) => {
          if (activeUserIdRef.current !== expectedUserId) return;
          setCartState({
            ownerId: expectedUserId,
            items: Array.isArray(data?.cart?.items) ? data.cart.items : EMPTY_ITEMS,
          });
          if (clampedQty < safeQty) {
            toast.warning(
              `Added ${clampedQty} ${product.unit} of ${product.name} (max available stock).`,
            );
          } else {
            toast.success(`Added ${product.name} to your cart.`);
          }
        })
        .catch((error: unknown) => {
          if (activeUserIdRef.current !== expectedUserId) return;
          toast.error(getErrorMessage(error));
        });

      return true;
    },
    [isPending, userId, isCustomer],
  );

  const updateQuantity = useCallback(
    (productId: string, nextQuantity: number) => {
      if (!isCustomer || !userId) return;

      const target = itemsRef.current.find(
        (item) => item.productId === productId,
      );
      if (!target) return;

      const expectedUserId = userId;
      const safeQty = Math.floor(nextQuantity);

      if (safeQty <= 0) {
        void apiRequest<CartApiResponse>(`/cart/items/${productId}`, {
          method: "DELETE",
        })
          .then((data) => {
            if (activeUserIdRef.current !== expectedUserId) return;
            setCartState({
              ownerId: expectedUserId,
              items: Array.isArray(data?.cart?.items) ? data.cart.items : EMPTY_ITEMS,
            });
            toast.success(`Removed ${target.name} from your cart.`);
          })
          .catch((error: unknown) => {
            if (activeUserIdRef.current !== expectedUserId) return;
            toast.error(getErrorMessage(error));
          });
        return;
      }

      if (safeQty > target.stock) {
        toast.warning(
          `Only ${target.stock} available in stock for ${target.name}.`,
        );
        if (target.quantity === target.stock) return;
      }

      const clampedQty = Math.min(safeQty, target.stock);

      void apiRequest<CartApiResponse>(`/cart/items/${productId}`, {
        method: "PATCH",
        body: { quantity: clampedQty },
      })
        .then((data) => {
          if (activeUserIdRef.current !== expectedUserId) return;
          setCartState({
            ownerId: expectedUserId,
            items: Array.isArray(data?.cart?.items) ? data.cart.items : EMPTY_ITEMS,
          });
        })
        .catch((error: unknown) => {
          if (activeUserIdRef.current !== expectedUserId) return;
          toast.error(getErrorMessage(error));
        });
    },
    [isCustomer, userId],
  );

  const incrementItem = useCallback(
    (productId: string) => {
      const target = itemsRef.current.find(
        (item) => item.productId === productId,
      );
      if (!target) return;
      updateQuantity(productId, target.quantity + 1);
    },
    [updateQuantity],
  );

  const decrementItem = useCallback(
    (productId: string) => {
      const target = itemsRef.current.find(
        (item) => item.productId === productId,
      );
      if (!target) return;
      updateQuantity(productId, target.quantity - 1);
    },
    [updateQuantity],
  );

  const removeItem = useCallback(
    (productId: string) => {
      if (!isCustomer || !userId) return;
      const target = itemsRef.current.find(
        (item) => item.productId === productId,
      );
      if (!target) return;

      const expectedUserId = userId;

      void apiRequest<CartApiResponse>(`/cart/items/${productId}`, {
        method: "DELETE",
      })
        .then((data) => {
          if (activeUserIdRef.current !== expectedUserId) return;
          setCartState({
            ownerId: expectedUserId,
            items: Array.isArray(data?.cart?.items) ? data.cart.items : EMPTY_ITEMS,
          });
          toast.success(`Removed ${target.name} from your cart.`);
        })
        .catch((error: unknown) => {
          if (activeUserIdRef.current !== expectedUserId) return;
          toast.error(getErrorMessage(error));
        });
    },
    [isCustomer, userId],
  );

  const clearCart = useCallback(
    (options?: { silent?: boolean }) => {
      if (!isCustomer || !userId) return;
      if (itemsRef.current.length === 0) return;

      const expectedUserId = userId;

      void apiRequest<{ message: string }>("/cart", { method: "DELETE" })
        .then(() => {
          if (activeUserIdRef.current !== expectedUserId) return;
          setCartState({ ownerId: expectedUserId, items: EMPTY_ITEMS });
          if (!options?.silent) {
            toast.success("Cart cleared.");
          }
        })
        .catch((error: unknown) => {
          if (activeUserIdRef.current !== expectedUserId) return;
          if (!options?.silent) {
            toast.error(getErrorMessage(error));
          }
        });
    },
    [isCustomer, userId],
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
