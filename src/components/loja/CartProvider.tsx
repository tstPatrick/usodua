"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";

export type CartItem = {
  variant_id: string; product_id: string; slug: string; name: string; color: string; size: string;
  price: number; pix_price?: number; image: string | null; quantity: number; max: number;
};

type Ctx = {
  items: CartItem[]; count: number; subtotal: number; pixSubtotal: (pixDiscount: number) => number; ready: boolean;
  add: (i: CartItem) => void; setQty: (variant_id: string, q: number) => void; remove: (variant_id: string) => void; clear: () => void;
};

const CartContext = createContext<Ctx | null>(null);
const KEY = "dua-sacola";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try { setItems(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { /* sacola vazia */ }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* sem armazenamento */ }
  }, [items, ready]);

  const value = useMemo<Ctx>(() => ({
    items, ready,
    count: items.reduce((s, i) => s + i.quantity, 0),
    subtotal: items.reduce((s, i) => s + i.price * i.quantity, 0),
    pixSubtotal: (d) => items.reduce((s, i) => s + (i.pix_price ?? Math.round(i.price * (1 - d) * 100) / 100) * i.quantity, 0),
    add: (n) => setItems((cur) => {
      const ex = cur.find((i) => i.variant_id === n.variant_id);
      if (ex) return cur.map((i) => i.variant_id === n.variant_id ? { ...i, quantity: Math.min(i.quantity + n.quantity, n.max), max: n.max, price: n.price, pix_price: n.pix_price } : i);
      return [...cur, { ...n, quantity: Math.min(n.quantity, n.max) }];
    }),
    setQty: (id, q) => setItems((cur) => cur.map((i) => i.variant_id === id ? { ...i, quantity: Math.max(1, Math.min(q, i.max)) } : i)),
    remove: (id) => setItems((cur) => cur.filter((i) => i.variant_id !== id)),
    clear: () => setItems([]),
  }), [items, ready]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const c = useContext(CartContext);
  if (!c) throw new Error("useCart fora do CartProvider");
  return c;
}
