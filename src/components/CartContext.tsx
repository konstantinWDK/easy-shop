"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  trackAddToCart,
  trackRemoveFromCart,
  trackViewCart,
  type DataLayerItem,
} from "@/lib/analytics";

function toDataLayerItem(item: CartItem): DataLayerItem {
  return {
    item_id: item.sku || String(item.productId),
    item_name: item.name,
    ...(item.variantLabel ? { item_variant: item.variantLabel } : {}),
    price: item.unitPriceTaxIncl,
    quantity: item.quantity,
  };
}

export interface CartItem {
  productId: number;
  variantId?: number;
  variantLabel?: string;
  name: string;
  slug: string;
  sku?: string | null;
  unitPriceTaxIncl: number;
  quantity: number;
  imageUrl: string;
}

interface CartContextValue {
  items: CartItem[];
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  addItem: (item: CartItem) => void;
  removeItem: (productId: number, variantId?: number) => void;
  updateQty: (productId: number, variantId: number | undefined, qty: number) => void;
  clearCart: () => void;
  totalItems: number;
  /** suma de precios sin promociones */
  totalPriceTaxIncl: number;
  /** promociones automáticas calculadas por el servidor (p. ej. Pack Cars) */
  promotions: CartPromotion[];
  promotionHints: CartPromotionHint[];
  promoDiscountIncl: number;
}

export interface CartPromotion {
  id: string;
  label: string;
  percent: number;
  units: number;
  discountIncl: number;
}
export interface CartPromotionHint {
  id: string;
  label: string;
  percent: number;
  have: number;
  need: number;
  minQty: number;
}

const CART_STORAGE_KEY = "easyshop_cart_v2";
const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setItems(
            parsed.filter(
              (i) =>
                i &&
                typeof i.productId === "number" &&
                typeof i.name === "string" &&
                typeof i.unitPriceTaxIncl === "number" &&
                typeof i.quantity === "number" &&
                i.quantity > 0
            )
          );
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage errors
    }
  }, [items, hydrated]);

  const addItem = (newItem: CartItem) => {
    setItems((prev) => {
      const idx = prev.findIndex(
        (i) => i.productId === newItem.productId && i.variantId === newItem.variantId
      );
      if (idx > -1) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: updated[idx].quantity + newItem.quantity,
        };
        return updated;
      }
      return [...prev, newItem];
    });
    trackAddToCart(toDataLayerItem(newItem));
    setIsOpen(true);
  };

  const removeItem = (productId: number, variantId?: number) => {
    setItems((prev) => {
      const removed = prev.find(
        (i) => i.productId === productId && i.variantId === variantId
      );
      if (removed) {
        trackRemoveFromCart(toDataLayerItem(removed));
      }
      return prev.filter((i) => !(i.productId === productId && i.variantId === variantId));
    });
  };

  const updateQty = (productId: number, variantId: number | undefined, qty: number) => {
    if (qty <= 0) {
      removeItem(productId, variantId);
      return;
    }
    setItems((prev) =>
      prev.map((i) =>
        i.productId === productId && i.variantId === variantId ? { ...i, quantity: qty } : i
      )
    );
  };

  const clearCart = () => setItems([]);

  const totalItems = items.reduce((acc, i) => acc + i.quantity, 0);
  const totalPriceTaxIncl = items.reduce((acc, i) => acc + i.unitPriceTaxIncl * i.quantity, 0);

  // Promociones automáticas: las calcula el servidor (el mismo cálculo que al cobrar).
  const [promo, setPromo] = useState<{ promotions: CartPromotion[]; hints: CartPromotionHint[]; discountIncl: number }>({
    promotions: [],
    hints: [],
    discountIncl: 0,
  });
  const promoKey = items.map((i) => `${i.productId}:${i.variantId ?? 0}:${i.quantity}`).join(",");
  useEffect(() => {
    if (!hydrated) return;
    if (!items.length) {
      setPromo({ promotions: [], hints: [], discountIncl: 0 });
      return;
    }
    const ctrl = new AbortController();
    const t = window.setTimeout(() => {
      fetch("/api/cart/promotions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })) }),
        signal: ctrl.signal,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.promotions)) setPromo({ promotions: d.promotions, hints: d.hints ?? [], discountIncl: Number(d.discountIncl) || 0 });
        })
        .catch(() => {});
    }, 250);
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promoKey, hydrated]);

  useEffect(() => {
    if (isOpen && items.length > 0) {
      trackViewCart(items.map(toDataLayerItem), totalPriceTaxIncl);
    }
  }, [isOpen]);

  return (
    <CartContext.Provider
      value={{
        items,
        isOpen,
        setIsOpen,
        addItem,
        removeItem,
        updateQty,
        clearCart,
        totalItems,
        totalPriceTaxIncl,
        promotions: promo.promotions,
        promotionHints: promo.hints,
        promoDiscountIncl: promo.discountIncl,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
