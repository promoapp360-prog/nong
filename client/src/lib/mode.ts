import { useSyncExternalStore } from "react";

/** Come vuole ricevere l'ordine il cliente: asporto, consegna o al tavolo (con il numero del tavolo). */
export type Mode = "PICKUP" | "DELIVERY" | "DINE_IN";
type State = { mode: Mode; table: string };
const KEY = "nong-mode-v1";
const MODES: Mode[] = ["PICKUP", "DELIVERY", "DINE_IN"];

function read(): State {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { mode: MODES.includes(v.mode) ? v.mode : "PICKUP", table: /^\d{1,3}$/.test(v.table ?? "") ? v.table : "" };
  } catch { return { mode: "PICKUP", table: "" }; }
}
let state: State = read();
const subs = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* modalità privata */ }
  subs.forEach(f => f());
}

export function useMode() {
  const s = useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb); }; }, () => state);
  return {
    ...s,
    setMode: (mode: Mode) => set({ mode }),
    setTable: (table: string) => set({ table: table.replace(/\D/g, "").slice(0, 3) }),
  };
}

/** Il QR sul tavolo apre /menu?tavolo=7: imposta «al tavolo» e il numero. */
export function applyTableFromUrl(): boolean {
  const t = new URLSearchParams(window.location.search).get("tavolo");
  if (!t || !/^\d{1,3}$/.test(t) || Number(t) < 1) return false;
  set({ mode: "DINE_IN", table: String(Number(t)) });
  return true;
}

/** Identifica questo telefono al tavolo («ognuno paga per sé»: un coperto per telefono). */
export function personKey(): string {
  const K = "nong-person-v1";
  try {
    let k = localStorage.getItem(K);
    if (!k || !/^[A-Za-z0-9-]{8,64}$/.test(k)) { k = crypto.randomUUID(); localStorage.setItem(K, k); }
    return k;
  } catch { return crypto.randomUUID(); }
}
