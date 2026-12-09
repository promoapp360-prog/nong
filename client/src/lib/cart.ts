import { useCallback, useEffect, useState } from "react";

const KEY = "nong-cart-v1";
export type CartLine = { productId: number; quantity: number };

const read = (): CartLine[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter(l => Number.isInteger(l?.productId) && Number.isInteger(l?.quantity) && l.quantity > 0) : [];
  } catch { return []; }
};

/** Il carrello resta sul dispositivo (localStorage, con fallback in memoria se non disponibile). */
export function useCart() {
  const [lines, setLines] = useState<CartLine[]>(read);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch { /* modalità privata */ } }, [lines]);
  const setQty = useCallback((productId: number, quantity: number) => setLines(prev => {
    const q = Math.max(0, Math.min(20, quantity));
    const rest = prev.filter(l => l.productId !== productId);
    return q === 0 ? rest : [...rest, { productId, quantity: q }];
  }), []);
  const qty = (id: number) => lines.find(l => l.productId === id)?.quantity ?? 0;
  const clear = useCallback(() => setLines([]), []);
  return { lines, qty, setQty, clear, count: lines.reduce((n, l) => n + l.quantity, 0) };
}
export const clearStoredCart = () => { try { localStorage.removeItem(KEY); } catch { /* ignora */ } };
