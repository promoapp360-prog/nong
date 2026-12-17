import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import bcrypt from "bcryptjs";
import { createApp } from "../server/app";
import { seedMenu, setAdminPassword } from "../server/services";
import { makeTestDb } from "./helpers";
import { romeToDate } from "@shared/time";

const NOW = new Date("2026-12-09T09:00:00Z");
let ctx: Awaited<ReturnType<typeof boot>>;
let cookie = "";

async function boot() {
  const db = await makeTestDb();
  await seedMenu(db);
  await setAdminPassword(db, await bcrypt.hash("password-lunga-123", 4));
  const app = createApp({ db, payments: { mode: "simulated", baseUrl: "" }, sessionSecret: "test-secret-0123456789", now: () => NOW, orderRateLimit: 1000 });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, init: RequestInit & { json?: unknown } = {}) => {
    const headers: Record<string, string> = {};
    if (init.json !== undefined) { headers["content-type"] = "application/json"; init.body = JSON.stringify(init.json); }
    if (cookie) headers.cookie = cookie;
    const res = await fetch(base + path, { ...init, headers });
    const text = await res.text();
    return { status: res.status, body: text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null, headers: res.headers };
  };
  return { db, server, call };
}
const dine = (over: object = {}) => ({
  idempotencyKey: crypto.randomUUID(), channel: "DINE_IN", tableNumber: "7", guests: 2, splitMode: "SHARED", privacyAccepted: true,
  items: [{ productId: 1, quantity: 1 }], ...over,
});
const pickup = (time: string) => ({
  idempotencyKey: crypto.randomUUID(), channel: "PICKUP", customerName: "Mario Rossi", phone: "333 1234567",
  scheduledFor: romeToDate("2026-12-09", time).toISOString(), privacyAccepted: true, items: [{ productId: 1, quantity: 1 }],
});

beforeAll(async () => {
  ctx = await boot();
  const r = await ctx.call("/api/admin/login", { method: "POST", json: { password: "password-lunga-123" } });
  cookie = r.headers.get("set-cookie")!.split(";")[0];
});
afterAll(() => { ctx.server.close(); });

describe("ordini al tavolo", () => {
  it("si ordina con il solo numero del tavolo, senza orario né telefono", async () => {
    const r = await ctx.call("/api/orders", { method: "POST", json: dine() });
    expect(r.status).toBe(201);
    const o = (await ctx.call(`/api/orders/${r.body.id}?t=${r.body.token}`)).body;
    expect(o).toMatchObject({ channel: "DINE_IN", tableNumber: "7", customerName: "Tavolo 7", deliveryFeeCents: 0 });
    expect(new Date(o.scheduledFor).getTime()).toBe(NOW.getTime());
  });
  it("il numero del tavolo è obbligatorio e deve esistere", async () => {
    expect((await ctx.call("/api/orders", { method: "POST", json: dine({ tableNumber: undefined }) })).status).toBe(400);
    expect((await ctx.call("/api/orders", { method: "POST", json: dine({ tableNumber: "abc" }) })).status).toBe(400);
    const far = await ctx.call("/api/orders", { method: "POST", json: dine({ tableNumber: "13" }) }); // il 13 non esiste
    expect(far.status).toBe(422); expect(far.body.code).toBe("table_invalid");
    expect((await ctx.call("/api/orders", { method: "POST", json: dine({ tableNumber: "0" }) })).status).toBe(422);
  });
  it("ritiro e consegna richiedono ancora nome, telefono e orario", async () => {
    const base = { idempotencyKey: crypto.randomUUID(), channel: "PICKUP", privacyAccepted: true, items: [{ productId: 1, quantity: 1 }] };
    expect((await ctx.call("/api/orders", { method: "POST", json: base })).status).toBe(400);
    expect((await ctx.call("/api/orders", { method: "POST", json: { ...base, customerName: "Mario", phone: "333 1234567" } })).status).toBe(400); // manca l'orario
  });
  it("gli ordini al tavolo non occupano le fasce del ritiro", async () => {
    for (let i = 0; i < 8; i++) await ctx.call("/api/orders", { method: "POST", json: dine({ tableNumber: String(i + 1) }) });
    const slots = (await ctx.call("/api/slots?channel=PICKUP&date=2026-12-09")).body;
    expect(slots.some((s: any) => s.available)).toBe(true);
    const r = await ctx.call("/api/orders", { method: "POST", json: pickup("19:00") });
    expect(r.status).toBe(201);
  });
  it("compaiono in cucina dopo il pagamento, con il tavolo", async () => {
    const r = await ctx.call("/api/orders", { method: "POST", json: dine({ tableNumber: "12" }) });
    await ctx.call(`/api/orders/${r.body.id}/simulate-payment?t=${r.body.token}`, { method: "POST", json: { outcome: "success" } });
    const list = (await ctx.call("/api/admin/orders")).body;
    expect(list.find((o: any) => o.id === r.body.id)).toMatchObject({ channel: "DINE_IN", tableNumber: "12", status: "NEW" });
  });
  it("si può spegnere dalle impostazioni", async () => {
    const s = (await ctx.call("/api/admin/settings")).body;
    expect(s.dineInEnabled).toBe(true); expect(s.tableNumbers).toHaveLength(28); expect(s.tableNumbers).not.toContain("27");
    await ctx.call("/api/admin/settings", { method: "PUT", json: { ...s, dineInEnabled: false } });
    const off = await ctx.call("/api/orders", { method: "POST", json: dine() });
    expect(off.status).toBe(409); expect(off.body.code).toBe("dinein_off");
    await ctx.call("/api/admin/settings", { method: "PUT", json: { ...s, dineInEnabled: true, tableNumbers: [...s.tableNumbers, "31"] } });
    expect((await ctx.call("/api/orders", { method: "POST", json: dine({ tableNumber: "31" }) })).status).toBe(201);
  });
});

describe("gestione completa del menu", () => {
  let catId = 0, prodId = 0;
  it("crea una categoria con nome inglese e uno slug unico", async () => {
    const a = await ctx.call("/api/admin/categories", { method: "POST", json: { name: "Piatti del giorno", nameEn: "Daily specials" } });
    expect(a.status).toBe(201); catId = a.body.id;
    const b = await ctx.call("/api/admin/categories", { method: "POST", json: { name: "Piatti del giorno" } });
    expect(b.body.slug).not.toBe(a.body.slug);
    await ctx.call(`/api/admin/categories/${b.body.id}`, { method: "DELETE", json: {} });
  });
  it("crea un piatto con tutti i campi e lo mostra nel menu dei clienti", async () => {
    const p = await ctx.call("/api/admin/products", { method: "POST", json: {
      categoryId: catId, name: "Anatra laccata", nameEn: "Lacquered duck", description: "Con pancake", descriptionEn: "With pancakes",
      priceCents: 1800, allergens: ["glutine"], popular: true,
    } });
    expect(p.status).toBe(201); prodId = p.body.id;
    const cat = (await ctx.call("/api/menu")).body.find((c: any) => c.id === catId);
    expect(cat.products[0]).toMatchObject({ name: "Anatra laccata", nameEn: "Lacquered duck", priceCents: 1800, popular: true });
    expect((await ctx.call("/api/admin/products", { method: "POST", json: { categoryId: 99999, name: "X", priceCents: 100 } })).status).toBe(404);
  });
  it("modifica nome, prezzo e categoria del piatto", async () => {
    const all = (await ctx.call("/api/admin/products")).body;
    const target = all.categories[0].id;
    const r = await ctx.call(`/api/admin/products/${prodId}`, { method: "PATCH", json: { name: "Anatra alla pechinese", priceCents: 2200, categoryId: target } });
    expect(r.body).toMatchObject({ name: "Anatra alla pechinese", priceCents: 2200, categoryId: target });
  });
  it("sposta piatti e categorie su e giù, anche se l'ordine di partenza era uguale", async () => {
    const before = (await ctx.call("/api/menu")).body;
    const first = before[0].products[0].id, second = before[0].products[1].id;
    await ctx.call(`/api/admin/products/${first}/move`, { method: "POST", json: { dir: 1 } });
    const after = (await ctx.call("/api/menu")).body;
    expect(after[0].products[0].id).toBe(second); expect(after[0].products[1].id).toBe(first);
    await ctx.call(`/api/admin/products/${first}/move`, { method: "POST", json: { dir: -1 } }); // torna com'era
    expect((await ctx.call("/api/menu")).body[0].products[0].id).toBe(first);
    const c0 = before[0].id, c1 = before[1].id;
    await ctx.call(`/api/admin/categories/${c0}/move`, { method: "POST", json: { dir: 1 } });
    const m = (await ctx.call("/api/menu")).body;
    expect(m[0].id).toBe(c1); expect(m[1].id).toBe(c0);
    expect((await ctx.call(`/api/admin/categories/${c0}/move`, { method: "POST", json: { dir: 2 } })).status).toBe(400);
  });
  it("eliminare un piatto non cambia lo storico degli ordini", async () => {
    const r = await ctx.call("/api/orders", { method: "POST", json: dine({ items: [{ productId: prodId, quantity: 1 }] }) });
    expect(r.status).toBe(201);
    await ctx.call(`/api/admin/products/${prodId}`, { method: "DELETE", json: {} });
    const o = (await ctx.call(`/api/orders/${r.body.id}?t=${r.body.token}`)).body;
    expect(o.items[0].name).toBe("Anatra alla pechinese");
    expect((await ctx.call("/api/orders", { method: "POST", json: dine({ items: [{ productId: prodId, quantity: 1 }] }) })).status).toBe(400);
  });
  it("eliminare una categoria toglie anche i suoi piatti", async () => {
    const menu = (await ctx.call("/api/menu")).body;
    const victim = menu[menu.length - 1];
    expect((await ctx.call(`/api/admin/categories/${victim.id}`, { method: "DELETE", json: {} })).status).toBe(200);
    const after = (await ctx.call("/api/menu")).body;
    expect(after.some((c: any) => c.id === victim.id)).toBe(false);
    expect(after.flatMap((c: any) => c.products).some((p: any) => victim.products.some((v: any) => v.id === p.id))).toBe(false);
  });
  it("tutto richiede l'accesso", async () => {
    const saved = cookie; cookie = "";
    expect((await ctx.call("/api/admin/categories", { method: "POST", json: { name: "x" } })).status).toBe(401);
    expect((await ctx.call("/api/admin/products/1", { method: "DELETE", json: {} })).status).toBe(401);
    cookie = saved;
  });
});
