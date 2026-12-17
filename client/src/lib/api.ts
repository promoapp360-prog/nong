import type { Settings } from "@shared/settings";

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string, public params?: Record<string, any>) { super(message); }
}

export async function api<T = any>(path: string, init: { method?: string; json?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method ?? (init.json !== undefined ? "POST" : "GET"),
    headers: init.json !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.json !== undefined ? JSON.stringify(init.json) : undefined,
    credentials: "same-origin",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || data.message || "Qualcosa è andato storto. Riprova.", data.code, data.params);
  return data as T;
}

export type Product = {
  id: number; categoryId: number; name: string; nameEn: string | null; nameZh?: string | null; description: string | null; descriptionEn: string | null; priceCents: number;
  imageUrl: string | null; allergens: string[]; popular: boolean; available: boolean;
};
export type MenuCategory = { id: number; name: string; nameEn: string | null; nameZh?: string | null; slug: string; products: Product[] };
export type AppConfig = { paymentMode: "simulated" | "stripe"; settings: Settings; dates: string[] };
export type Slot = { time: string; iso: string; available: boolean; reason?: "full" | "past" };

export type PublicOrder = {
  id: string; number: number; channel: "PICKUP" | "DELIVERY" | "DINE_IN"; tableNumber: string | null; status: string; paymentStatus: string;
  paymentProvider: "SIMULATED" | "STRIPE" | "COUNTER"; paymentUrl: string | null; customerName: string;
  address: string | null; city: string | null; scheduledFor: string; subtotalCents: number;
  deliveryFeeCents: number; totalCents: number; notes: string | null;
  coverCount: number; coverCents: number; personNo: number | null;
  items: { name: string; nameEn: string | null; nameZh?: string | null; unitCents: number; quantity: number }[];
};

// Formati data/ora in italiano (usati dall'area di gestione; i clienti usano quelli di i18n).
export const timeIT = (iso: string) => new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(new Date(iso));
export const dateTimeIT = (iso: string) => new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(new Date(iso));
