import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import type { AddressInfo } from "node:net";
import bcrypt from "bcryptjs";
import { createApp } from "../server/app";
import { backfillEnglish, seedMenu, setAdminPassword } from "../server/services";
import { makeTestDb } from "./helpers";
import { romeToDate } from "@shared/time";
import type { Db } from "../server/db";
import type { PaymentConfig } from "../server/payments";

const NOW = new Date("2026-12-09T09:00:00Z"); // mer 09/12/2026 10:00 a Roma
let t = NOW;
const slot = (time: string, date = "2026-12-09") => romeToDate(date, time).toISOString();

async function boot(payments: PaymentConfig, fetchImpl?: any) {
  const db = await makeTestDb();
  await seedMenu(db);
  await setAdminPassword(db, await bcrypt.hash("password-lunga-123", 4));
  const app = createApp({ db, payments, sessionSecret: "test-secret-0123456789", now: () => t, fetchImpl, orderRateLimit: 1000 });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, init: RequestInit & { json?: unknown; cookie?: string } = {}) => {
    const headers: Record<string, string> = { ...(init.headers as any) };
    if (init.json !== undefined) { headers["content-type"] = "application/json"; init.body = JSON.stringify(init.json); }
    if (init.cookie) headers.cookie = init.cookie;
    const res = await fetch(base + path, { ...init, headers });
    const text = await res.text();
    return { status: res.status, body: text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null, headers: res.headers };
  };
  return { db, server, call };
}

const order = (over: object = {}) => ({
  idempotencyKey: crypto.randomUUID(), channel: "PICKUP", customerName: "Mario Rossi", phone: "333 1234567",
  scheduledFor: slot("19:00"), privacyAccepted: true, items: [{ productId: 1, quantity: 2 }], ...over,
});

describe("ordini con pagamento simulato", () => {
  let ctx: Awaited<ReturnType<typeof boot>>;
  beforeAll(async () => { t = NOW; ctx = await boot({ mode: "simulated", baseUrl: "" }); });
  afterAll(() => { ctx.server.close(); });

  it("health e menu", async () => {
    expect((await ctx.call("/api/health")).body).toEqual({ ok: true });
    const menu = (await ctx.call("/api/menu")).body;
    expect(menu).toHaveLength(26);
    expect(menu[0].name).toBe("Antipasti");
  });

  it("il menu ha i nomi inglesi e l'ordine ne conserva una copia", async () => {
    const menu = (await ctx.call("/api/menu")).body;
    expect(menu[0]).toMatchObject({ name: "Antipasti", nameEn: "Starters" });
    expect(menu.flatMap((c: any) => c.products).every((p: any) => p.nameEn)).toBe(true);
    const r = await ctx.call("/api/orders", { method: "POST", json: order({ scheduledFor: slot("18:45") }) });
    const o = (await ctx.call(`/api/orders/${r.body.id}?t=${r.body.token}`)).body;
    expect(o.items[0]).toMatchObject({ name: "Ravioli di cristallo con gamberi (4 pezzi)", nameEn: "Crystal prawn dumplings (4 pcs)" });
  });

  it("gli errori per il cliente hanno un codice traducibile", async () => {
    const low = await ctx.call("/api/orders", { method: "POST", json: order({ channel: "DELIVERY", address: "Via Roma 1", city: "Milano", scheduledFor: slot("20:00"), items: [{ productId: 1, quantity: 1 }] }) });
    expect(low.body).toMatchObject({ code: "min_order", params: { min: 1500 } });
    expect((await ctx.call("/api/orders", { method: "POST", json: order({ scheduledFor: slot("19:07") }) })).body.code).toBe("slot_unavailable");
    expect((await ctx.call(`/api/orders/abc?t=wrongwrongwrong`)).body.code).toBe("order_not_found");
  });

  it("ricalcola il prezzo sul server e non si fida del client", async () => {
    const r = await ctx.call("/api/orders", { method: "POST", json: { ...order(), items: [{ productId: 1, quantity: 2 }], totalCents: 1 } });
    expect(r.status).toBe(201);
    const o = (await ctx.call(`/api/orders/${r.body.id}?t=${r.body.token}`)).body;
    expect(o.subtotalCents).toBe(1200); // 2 × ravioli di cristallo 6,00 €
    expect(o.totalCents).toBe(1200);
    expect(o.status).toBe("AWAITING_PAYMENT"); expect(o.paymentStatus).toBe("PENDING");
  });

  it("la consegna aggiunge il costo e rispetta il minimo d'ordine", async () => {
    const low = await ctx.call("/api/orders", { method: "POST", json: order({ channel: "DELIVERY", address: "Via Roma 1", city: "Milano", scheduledFor: slot("20:00") }) });
    expect(low.status).toBe(422); // 12,00 € < minimo 15,00 €
    const ok = await ctx.call("/api/orders", { method: "POST", json: order({ channel: "DELIVERY", address: "Via Roma 1", city: "Milano", scheduledFor: slot("20:00"), items: [{ productId: 1, quantity: 3 }] }) });
    expect(ok.status).toBe(201);
    const o = (await ctx.call(`/api/orders/${ok.body.id}?t=${ok.body.token}`)).body;
    expect(o.subtotalCents).toBe(1800); expect(o.deliveryFeeCents).toBe(300); expect(o.totalCents).toBe(2100);
  });

  it("è idempotente: stesso invio = stesso ordine", async () => {
    const body = order({ scheduledFor: slot("19:15") });
    const a = await ctx.call("/api/orders", { method: "POST", json: body });
    const b = await ctx.call("/api/orders", { method: "POST", json: body });
    expect(b.body.id).toBe(a.body.id);
  });

  it("rifiuta orari fuori fascia o già passati e prodotti inesistenti", async () => {
    expect((await ctx.call("/api/orders", { method: "POST", json: order({ scheduledFor: slot("19:07") }) })).status).toBe(409);
    expect((await ctx.call("/api/orders", { method: "POST", json: order({ scheduledFor: slot("10:00") }) })).status).toBe(409);
    expect((await ctx.call("/api/orders", { method: "POST", json: order({ items: [{ productId: 99999, quantity: 1 }] }) })).status).toBe(400);
  });

  it("limita gli ordini per fascia", async () => {
    const at = slot("21:00");
    for (let i = 0; i < 6; i++) expect((await ctx.call("/api/orders", { method: "POST", json: order({ scheduledFor: at }) })).status).toBe(201);
    const seventh = await ctx.call("/api/orders", { method: "POST", json: order({ scheduledFor: at }) });
    expect(seventh.status).toBe(409);
    const slots = (await ctx.call("/api/slots?channel=PICKUP&date=2026-12-09")).body;
    expect(slots.find((s: any) => s.time === "21:00")).toMatchObject({ available: false, reason: "full" });
  });

  it("l'ordine non è visibile senza il token giusto", async () => {
    const r = await ctx.call("/api/orders", { method: "POST", json: order({ scheduledFor: slot("19:30") }) });
    expect((await ctx.call(`/api/orders/${r.body.id}`)).status).toBe(404);
    expect((await ctx.call(`/api/orders/${r.body.id}?t=sbagliato0000`)).status).toBe(404);
  });

  it("pagamento simulato: rifiuto poi successo, e doppio click non duplica", async () => {
    const r = await ctx.call("/api/orders", { method: "POST", json: order({ scheduledFor: slot("19:45") }) });
    const url = `/api/orders/${r.body.id}/simulate-payment?t=${r.body.token}`;
    expect((await ctx.call(url, { method: "POST", json: { outcome: "failure" } })).status).toBe(402);
    expect((await ctx.call(`/api/orders/${r.body.id}?t=${r.body.token}`)).body.status).toBe("AWAITING_PAYMENT");
    expect((await ctx.call(url, { method: "POST", json: { outcome: "success" } })).body.ok).toBe(true);
    expect((await ctx.call(url, { method: "POST", json: { outcome: "success" } })).body.already).toBe(true);
    const o = (await ctx.call(`/api/orders/${r.body.id}?t=${r.body.token}`)).body;
    expect(o.status).toBe("NEW"); expect(o.paymentStatus).toBe("PAID");
  });

  it("un ordine non pagato scade e libera la fascia", async () => {
    const at = slot("22:00");
    const r = await ctx.call("/api/orders", { method: "POST", json: order({ scheduledFor: at }) });
    t = new Date(NOW.getTime() + 40 * 60000);
    const login = await ctx.call("/api/admin/login", { method: "POST", json: { password: "password-lunga-123" } });
    const cookie = login.headers.get("set-cookie")!.split(";")[0];
    await ctx.call("/api/admin/orders", { cookie });
    expect((await ctx.call(`/api/orders/${r.body.id}?t=${r.body.token}`)).body.status).toBe("CANCELLED");
    t = NOW;
  });

  it("backfillEnglish completa solo i nomi mancanti e non tocca quelli modificati", async () => {
    const { products } = await import("@shared/schema");
    const { eq } = await import("drizzle-orm");
    await ctx.db.update(products).set({ nameEn: null }).where(eq(products.id, 2));
    await ctx.db.update(products).set({ nameEn: "Custom name" }).where(eq(products.id, 3));
    await backfillEnglish(ctx.db);
    const rows = await ctx.db.select().from(products).where(eq(products.id, 2));
    expect(rows[0].nameEn).toBe("Vegetable dumplings, steamed (4 pcs)".replace("Vegetable dumplings, steamed", "Steamed vegetable dumplings"));
    expect((await ctx.db.select().from(products).where(eq(products.id, 3)))[0].nameEn).toBe("Custom name");
  });

  describe("area admin", () => {
    let cookie = "";
    it("richiede la sola password (nessuna email)", async () => {
      expect((await ctx.call("/api/admin/orders")).status).toBe(401);
      expect((await ctx.call("/api/admin/login", { method: "POST", json: { password: "sbagliata" } })).status).toBe(401);
      const ok = await ctx.call("/api/admin/login", { method: "POST", json: { password: "password-lunga-123" } });
      expect(ok.status).toBe(200); cookie = ok.headers.get("set-cookie")!.split(";")[0];
    });
    it("gli ordini pagati arrivano in cucina e seguono il flusso di stato", async () => {
      const list = (await ctx.call("/api/admin/orders", { cookie })).body;
      expect(list.length).toBeGreaterThan(0);
      expect(list.every((o: any) => o.status === "NEW" && o.paymentStatus === "PAID")).toBe(true);
      expect(list[0].publicToken).toBeUndefined();
      const id = list[0].id;
      const post = (status: string) => ctx.call(`/api/admin/orders/${id}/status`, { method: "POST", cookie, json: { status } });
      expect((await post("READY")).status).toBe(409);           // salto di stato non consentito
      expect((await post("PREPARING")).status).toBe(200);
      expect((await post("READY")).status).toBe(200);
      expect((await post("COMPLETED")).status).toBe(200);
      expect((await post("CANCELLED")).status).toBe(409);
    });
    it("annullare un ordine pagato simulato lo rimborsa (simulazione)", async () => {
      const r = await ctx.call("/api/orders", { method: "POST", json: order({ scheduledFor: slot("20:15") }) });
      await ctx.call(`/api/orders/${r.body.id}/simulate-payment?t=${r.body.token}`, { method: "POST", json: { outcome: "success" } });
      const c = await ctx.call(`/api/admin/orders/${r.body.id}/status`, { method: "POST", cookie, json: { status: "CANCELLED" } });
      expect(c.body).toMatchObject({ status: "CANCELLED", paymentStatus: "REFUNDED", refundNeeded: false });
    });
    it("rifiuta modifiche non JSON e gestisce menu e impostazioni", async () => {
      expect((await ctx.call("/api/admin/settings", { method: "PUT", cookie, headers: { "content-type": "text/plain" }, body: "x" })).status).toBe(415);
      const products = (await ctx.call("/api/admin/products", { cookie })).body.products;
      const p = await ctx.call(`/api/admin/products/${products[0].id}`, { method: "PATCH", cookie, json: { available: false, priceCents: 650 } });
      expect(p.body).toMatchObject({ available: false, priceCents: 650 });
      const blocked = await ctx.call("/api/orders", { method: "POST", json: order({ scheduledFor: slot("20:30") }) });
      expect(blocked.status).toBe(409); // piatto non disponibile
      const s = (await ctx.call("/api/admin/settings", { cookie })).body;
      expect((await ctx.call("/api/admin/settings", { method: "PUT", cookie, json: { ...s, acceptingOrders: false } })).status).toBe(200);
      expect((await ctx.call("/api/orders", { method: "POST", json: order({ items: [{ productId: products[1].id, quantity: 1 }] }) })).status).toBe(409);
      expect((await ctx.call("/api/slots?channel=PICKUP&date=2026-12-09")).body).toEqual([]);
      expect((await ctx.call("/api/admin/settings", { method: "PUT", cookie, json: { ...s, deliveryFeeCents: -5 } })).status).toBe(400);
    });
    it("logout chiude la sessione", async () => {
      await ctx.call("/api/admin/logout", { method: "POST", cookie, json: {} });
      expect((await ctx.call("/api/admin/orders", { cookie })).status).toBe(401);
    });
  });
});

describe("pagamento Stripe (con rete simulata)", () => {
  const secret = "whsec_test_123";
  let ctx: Awaited<ReturnType<typeof boot>>;
  let stripeOrder: { id: string; token: string };
  let calls: { url: string; body: string; headers: Record<string, string> }[] = [];
  const sign = (body: string, ts = Math.floor(Date.now() / 1000)) => `t=${ts},v1=${createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex")}`;
  const fakeFetch = async (url: string, init: any) => {
    calls.push({ url, body: init.body, headers: init.headers });
    return { ok: true, status: 200, json: async () => ({ id: "cs_test_1", url: "https://checkout.stripe.com/c/pay/cs_test_1" }) };
  };
  beforeAll(async () => { t = NOW; ctx = await boot({ mode: "stripe", baseUrl: "https://nong.example", secretKey: "sk_test_x", webhookSecret: secret }, fakeFetch); });
  afterAll(() => { ctx.server.close(); });

  const event = (type: string, o: object) => JSON.stringify({ id: "evt_" + Math.random(), type, data: { object: o } });
  const hook = (body: string, sig = sign(body)) => ctx.call("/api/stripe/webhook", { method: "POST", body, headers: { "stripe-signature": sig, "content-type": "application/json" } });

  it("crea la sessione Checkout con importi dal server e porta il cliente su Stripe", async () => {
    const r = await ctx.call("/api/orders", { method: "POST", json: order({ channel: "DELIVERY", address: "Via Roma 1", city: "Milano", items: [{ productId: 1, quantity: 3 }] }) });
    expect(r.body.redirectUrl).toBe("https://checkout.stripe.com/c/pay/cs_test_1");
    const form = new URLSearchParams(calls[0].body);
    expect(form.get("line_items[0][price_data][unit_amount]")).toBe("600");
    expect(form.get("line_items[1][price_data][unit_amount]")).toBe("300"); // consegna
    expect(form.get("client_reference_id")).toBe(r.body.id);
    expect(calls[0].headers.Authorization).toBe("Bearer sk_test_x");
    // il simulatore è spento in modalità Stripe
    expect((await ctx.call(`/api/orders/${r.body.id}/simulate-payment?t=${r.body.token}`, { method: "POST", json: { outcome: "success" } })).status).toBe(404);
    stripeOrder = r.body;
  });

  it("il webhook rifiuta firme false e non segna pagato dal browser", async () => {
    const o = stripeOrder;
    const body = event("checkout.session.completed", { id: "cs_test_1", client_reference_id: o.id, payment_status: "paid", currency: "eur", amount_total: 2100 });
    expect((await hook(body, "t=1,v1=" + "a".repeat(64))).status).toBe(400);
    expect((await ctx.call(`/api/orders/${o.id}?t=${o.token}`)).body.paymentStatus).toBe("PENDING");
  });

  it("importo diverso = non pagato; importo corretto = pagato una sola volta", async () => {
    const o = stripeOrder;
    const wrong = event("checkout.session.completed", { id: "cs_test_1", client_reference_id: o.id, payment_status: "paid", currency: "eur", amount_total: 100 });
    expect((await hook(wrong)).body.result).toBe("amount-mismatch");
    const good = event("checkout.session.completed", { id: "cs_test_1", client_reference_id: o.id, payment_status: "paid", currency: "eur", amount_total: 2100 });
    expect((await hook(good)).body.result).toBe("paid");
    expect((await hook(good)).body.result).toBe("already-processed");
    const view = (await ctx.call(`/api/orders/${o.id}?t=${o.token}`)).body;
    expect(view).toMatchObject({ status: "NEW", paymentStatus: "PAID", paymentProvider: "STRIPE" });
  });

  it("sessione scaduta annulla l'ordine non pagato; ordine pagato resta da rimborsare a mano", async () => {
    calls = [];
    const r = await ctx.call("/api/orders", { method: "POST", json: order({ scheduledFor: slot("20:45") }) });
    const exp = event("checkout.session.expired", { id: "cs_test_1", client_reference_id: r.body.id });
    // paymentRef dell'ordine è "cs_test_1" (la rete finta risponde sempre così)
    expect((await hook(exp)).body.result).toBe("failed");
    expect((await ctx.call(`/api/orders/${r.body.id}?t=${r.body.token}`)).body.status).toBe("CANCELLED");
  });

  it("se Stripe è irraggiungibile l'ordine non resta appeso", async () => {
    const bad = await boot({ mode: "stripe", baseUrl: "https://nong.example", secretKey: "sk_test_x", webhookSecret: secret },
      async () => ({ ok: false, status: 500, json: async () => ({}) }));
    const r = await bad.call("/api/orders", { method: "POST", json: order() });
    expect(r.status).toBe(502);
    bad.server.close();
  });
});
