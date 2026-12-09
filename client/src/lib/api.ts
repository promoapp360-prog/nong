import type { Settings } from "@shared/settings";

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }

export async function api<T = any>(path: string, init: { method?: string; json?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method ?? (init.json !== undefined ? "POST" : "GET"),
    headers: init.json !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.json !== undefined ? JSON.stringify(init.json) : undefined,
    credentials: "same-origin",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || data.message || "Qualcosa è andato storto. Riprova.");
  return data as T;
}

export type Product = {
  id: number; categoryId: number; name: string; description: string | null; priceCents: number;
  imageUrl: string | null; allergens: string[]; popular: boolean; available: boolean;
};
export type MenuCategory = { id: number; name: string; slug: string; products: Product[] };
export type AppConfig = { paymentMode: "simulated" | "stripe"; settings: Settings; dates: string[] };
export type Slot = { time: string; iso: string; available: boolean; reason?: "full" | "past" };

export type PublicOrder = {
  id: string; number: number; channel: "PICKUP" | "DELIVERY"; status: string; paymentStatus: string;
  paymentProvider: "SIMULATED" | "STRIPE"; paymentUrl: string | null; customerName: string;
  address: string | null; city: string | null; scheduledFor: string; subtotalCents: number;
  deliveryFeeCents: number; totalCents: number; notes: string | null;
  items: { name: string; unitCents: number; quantity: number }[];
};

export const dayLabel = (date: string, today: string) => {
  if (date === today) return "Oggi";
  const d = new Date(date + "T12:00:00Z");
  const tomorrow = new Date(today + "T12:00:00Z"); tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  if (d.toISOString().slice(0, 10) === tomorrow.toISOString().slice(0, 10)) return "Domani";
  return new Intl.DateTimeFormat("it-IT", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(d);
};
export const timeIT = (iso: string) => new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(new Date(iso));
export const dateTimeIT = (iso: string) => new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(new Date(iso));
