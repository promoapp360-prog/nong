import { createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { orders, orderItems } from "@shared/schema";
import { HttpError, markPaid, markPaymentFailed } from "./services";
import type { Db } from "./db";

type Order = typeof orders.$inferSelect;
type Item = typeof orderItems.$inferSelect;

/**
 * Pagamenti: tutto con carta, sia per ritiro sia per consegna.
 *  - "simulated" (predefinito): pagina di prova, nessun addebito reale, nessun dato di carta.
 *  - "stripe": Stripe Checkout ospitato; l'ordine passa a "pagato" SOLO dal webhook firmato.
 * Per passare a Stripe basta impostare PAYMENTS_MODE=stripe e i tre Secrets Stripe.
 */
export type PaymentConfig =
  | { mode: "simulated"; baseUrl: string }
  | { mode: "stripe"; baseUrl: string; secretKey: string; webhookSecret: string };

export function loadPaymentConfig(env: NodeJS.ProcessEnv = process.env): PaymentConfig {
  const baseUrl = (env.PUBLIC_BASE_URL || "").replace(/\/+$/, "");
  if ((env.PAYMENTS_MODE || "simulated") !== "stripe") return { mode: "simulated", baseUrl };
  const { STRIPE_SECRET_KEY: secretKey, STRIPE_WEBHOOK_SECRET: webhookSecret } = env;
  if (!secretKey || !webhookSecret || !baseUrl.startsWith("https://"))
    throw new Error("PAYMENTS_MODE=stripe richiede STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET e PUBLIC_BASE_URL (https).");
  return { mode: "stripe", baseUrl, secretKey, webhookSecret };
}

export type StartedPayment = { provider: "SIMULATED" | "STRIPE"; ref: string | null; redirectUrl: string };
type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) =>
  Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

export async function startPayment(cfg: PaymentConfig, order: Order, items: Item[], fetchImpl: FetchLike = fetch as unknown as FetchLike, nowSec = Math.floor(Date.now() / 1000)): Promise<StartedPayment> {
  const rel = `/pagamento/${order.id}?t=${order.publicToken}`;
  if (cfg.mode === "simulated") return { provider: "SIMULATED", ref: null, redirectUrl: rel };

  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("client_reference_id", order.id);
  form.set("metadata[order_id]", order.id);
  form.set("success_url", `${cfg.baseUrl}/ordine/${order.id}?t=${order.publicToken}`);
  form.set("cancel_url", `${cfg.baseUrl}${rel}&annullato=1`);
  form.set("expires_at", String(nowSec + 31 * 60)); // minimo consentito da Stripe: 30 minuti
  if (order.email) form.set("customer_email", order.email);
  const lines = items.map(i => ({ name: i.name, cents: i.unitCents, qty: i.quantity }));
  if (order.deliveryFeeCents > 0) lines.push({ name: "Consegna a domicilio", cents: order.deliveryFeeCents, qty: 1 });
  lines.forEach((l, n) => {
    form.set(`line_items[${n}][quantity]`, String(l.qty));
    form.set(`line_items[${n}][price_data][currency]`, "eur");
    form.set(`line_items[${n}][price_data][unit_amount]`, String(l.cents));
    form.set(`line_items[${n}][price_data][product_data][name]`, l.name.slice(0, 120));
  });
  const res = await fetchImpl("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.secretKey}`, "Content-Type": "application/x-www-form-urlencoded",
      "Idempotency-Key": `order-${order.id}`,
    },
    body: form.toString(),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.url || !body.id) throw new HttpError(502, "Pagamento online momentaneamente non disponibile. Riprova tra poco.");
  return { provider: "STRIPE", ref: body.id, redirectUrl: body.url };
}

/** Verifica la firma `Stripe-Signature` (schema v1, HMAC-SHA256) con tolleranza di 5 minuti. */
export function verifyStripeSignature(rawBody: Buffer | string, header: string | undefined, secret: string, nowSec = Math.floor(Date.now() / 1000), toleranceSec = 300) {
  if (!header) return false;
  const parts = header.split(",").map(p => p.trim().split("=") as [string, string]);
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !sigs.length || !/^\d+$/.test(t) || Math.abs(nowSec - Number(t)) > toleranceSec) return false;
  const expected = createHmac("sha256", secret).update(`${t}.`).update(rawBody).digest();
  return sigs.some(sig => {
    if (!/^[0-9a-f]{64}$/i.test(sig)) return false;
    return timingSafeEqual(Buffer.from(sig, "hex"), expected);
  });
}

type StripeEvent = { id: string; type: string; data: { object: any } };

/** Applica un evento Stripe già verificato. Ritorna una stringa che descrive l'esito (utile nei test). */
export async function handleStripeEvent(db: Db, ev: StripeEvent, now: Date): Promise<string> {
  const s = ev.data?.object;
  if (!s || typeof s.client_reference_id !== "string") return "ignored";
  const [order] = await db.select().from(orders).where(eq(orders.id, s.client_reference_id));
  if (!order || order.paymentProvider !== "STRIPE" || order.paymentRef !== s.id) return "unknown-order";

  if (ev.type === "checkout.session.completed" || ev.type === "checkout.session.async_payment_succeeded") {
    if (s.payment_status !== "paid") return "not-paid-yet";
    // L'importo deve coincidere col totale calcolato dal server: mai fidarsi del browser.
    if (s.currency !== "eur" || s.amount_total !== order.totalCents) return "amount-mismatch";
    return (await markPaid(db, order.id, s.id, now)) ? "paid" : "already-processed";
  }
  if (ev.type === "checkout.session.expired" || ev.type === "checkout.session.async_payment_failed")
    return (await markPaymentFailed(db, order.id, now)) ? "failed" : "already-processed";
  return "ignored";
}
