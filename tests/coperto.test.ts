import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import bcrypt from "bcryptjs";
import { createApp } from "../server/app";
import { seedMenu, setAdminPassword } from "../server/services";
import { makeTestDb } from "./helpers";

// Coperto 2 € a persona, solo al tavolo. Piatto id 1 = Ravioli di cristallo (6 €).
let base = ""; let cookie = ""; let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
let clock = new Date("2026-12-18T19:00:00Z");
const call = async (p: string, json?: unknown, method = json === undefined ? "GET" : "POST") => {
  const headers: Record<string, string> = {}; if (json !== undefined) headers["content-type"] = "application/json"; if (cookie) headers.cookie = cookie;
  const r = await fetch(base + p, { method, headers, body: json === undefined ? undefined : JSON.stringify(json) });
  const text = await r.text(); let body: any; try { body = JSON.parse(text); } catch { body = text; }
  return { status: r.status, body, headers: r.headers };
};
const order = (o: Record<string, unknown>) => call("/api/orders", { idempotencyKey: crypto.randomUUID(), channel: "DINE_IN", privacyAccepted: true, items: [{ productId: 1, quantity: 1 }], ...o });
const pay = (o: { id: string; token: string }) => call(`/api/orders/${o.id}/simulate-payment`, { token: o.token, outcome: "success" });
const view = async (o: { id: string; token: string }) => (await call(`/api/orders/${o.id}?t=${o.token}`)).body;

beforeAll(async () => {
  const db = await makeTestDb(); await seedMenu(db);
  await setAdminPassword(db, await bcrypt.hash("promoapp", 4));
  server = createApp({ db, payments: { mode: "simulated", baseUrl: "" }, sessionSecret: "test-secret-0123456789", orderRateLimit: 1000, now: () => clock }).listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const l = await call("/api/admin/login", { password: "promoapp" }); cookie = l.headers.get("set-cookie")!.split(";")[0];
});
afterAll(() => server.close());

describe("tavoli e coperto", () => {
  it("il 13 e il 27 non esistono; il primo ordine chiede quante persone e come ordinano", async () => {
    expect((await call("/api/tables/13")).status).toBe(404);
    expect((await call("/api/tables/27")).status).toBe(404);
    expect((await call("/api/tables/5")).body).toMatchObject({ coverCents: 200, session: null });
    const r = await order({ tableNumber: "5" });
    expect(r.status).toBe(422); expect(r.body.code).toBe("table_setup");
  });

  it("capotavola: 4 persone = 8 € di coperto una volta sola, i giri dopo senza coperto", async () => {
    const a = (await order({ tableNumber: "4", guests: 4, splitMode: "SHARED", personKey: "persona-aaaa" })).body;
    expect(await view(a)).toMatchObject({ coverCount: 4, coverCents: 800, totalCents: 600 + 800 });
    await pay(a);
    expect((await call("/api/tables/4?person=persona-bbbb")).body.session).toMatchObject({ guests: 4, mode: "SHARED", coverCount: 0 });
    const b = (await order({ tableNumber: "4", personKey: "persona-bbbb" })).body; // secondo giro (dolci)
    expect(await view(b)).toMatchObject({ coverCount: 0, coverCents: 0, totalCents: 600 });
  });

  it("ognuno per sé: ogni telefono paga il suo coperto una volta, e ha il suo numero di persona", async () => {
    const p1 = (await order({ tableNumber: "8", guests: 3, splitMode: "SPLIT", personKey: "telefono-uno" })).body;
    const p2 = (await order({ tableNumber: "8", personKey: "telefono-due", guests: 9, splitMode: "SHARED" })).body; // il tavolo è già aperto: valgono le scelte iniziali
    expect(await view(p1)).toMatchObject({ coverCount: 1, coverCents: 200, totalCents: 800, personNo: 1 });
    expect(await view(p2)).toMatchObject({ coverCount: 1, coverCents: 200, personNo: 2 });
    await pay(p1);
    const again = (await order({ tableNumber: "8", personKey: "telefono-uno" })).body; // la stessa persona ordina ancora
    expect(await view(again)).toMatchObject({ coverCount: 0, personNo: 1, totalCents: 600 });
  });

  it("un ordine non pagato e scaduto non conta: il coperto si ripaga", async () => {
    const x = (await order({ tableNumber: "9", guests: 2, splitMode: "SHARED" })).body;
    expect((await view(x)).coverCount).toBe(2);
    clock = new Date(clock.getTime() + 40 * 60000); // oltre i 35 minuti di attesa del pagamento
    const y = (await order({ tableNumber: "9" })).body;
    expect((await view(y)).coverCount).toBe(2);
  });

  it("alla cassa: va subito in cucina come «da pagare» e Gestione lo segna incassato", async () => {
    const r = await order({ tableNumber: "11", guests: 2, splitMode: "SHARED", payAt: "COUNTER" });
    expect(r.status).toBe(201); expect(r.body.redirectUrl).toMatch(/^\/ordine\//);
    expect(await view(r.body)).toMatchObject({ status: "NEW", paymentStatus: "PENDING", paymentProvider: "COUNTER", totalCents: 1000 });
    const list = (await call("/api/admin/orders?scope=open")).body;
    expect(list.find((o: any) => o.id === r.body.id)).toMatchObject({ tableGuests: 2, tableMode: "SHARED", coverCount: 2 });
    expect((await call(`/api/admin/orders/${r.body.id}/paid`, {})).status).toBe(200);
    expect((await view(r.body)).paymentStatus).toBe("PAID");
    expect((await order({ channel: "PICKUP", payAt: "COUNTER", tableNumber: undefined })).status).toBe(400); // la cassa è solo al tavolo
  });

  it("Admin vede i tavoli aperti e li libera; dopo si riparte da «quanti siete?»", async () => {
    const tables = (await call("/api/admin/tables")).body;
    const t11 = tables.find((t: any) => t.tableNumber === "11");
    expect(t11).toMatchObject({ guests: 2, covers: 2, paidCents: 1000 });
    expect((await call(`/api/admin/tables/${t11.id}/close`, {})).status).toBe(200);
    expect((await call("/api/tables/11")).body.session).toBeNull();
    expect((await order({ tableNumber: "11" })).body.code).toBe("table_setup");
  });

  it("dopo 4 ore il tavolo si chiude da solo", async () => {
    await order({ tableNumber: "20", guests: 2, splitMode: "SHARED", payAt: "COUNTER" });
    clock = new Date(clock.getTime() + 4.5 * 3600_000);
    expect((await call("/api/tables/20")).body.session).toBeNull();
  });
});
