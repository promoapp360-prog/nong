import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { createApp } from "../server/app";
import { DEFAULT_PHOTOS, applyDefaultPhotos, seedMenu, setAdminPassword } from "../server/services";
import { makeTestDb } from "./helpers";
import { images, products } from "@shared/schema";
import { MENU_PHOTOS } from "@shared/menu-photos";
import { ITEM_ZH } from "@shared/menu-zh";
import { existsSync } from "node:fs";
import path from "node:path";

// Un JPEG minimo valido (solo intestazione e fine): basta per il riconoscimento del formato.
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.from([0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]), Buffer.alloc(200, 7), Buffer.from([0xff, 0xd9])]);
let ctx: Awaited<ReturnType<typeof boot>>;
let cookie = "";

async function boot() {
  const db = await makeTestDb();
  await seedMenu(db);
  await setAdminPassword(db, await bcrypt.hash("password-lunga-123", 4));
  const app = createApp({ db, payments: { mode: "simulated", baseUrl: "" }, sessionSecret: "test-secret-0123456789", orderRateLimit: 1000 });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (p: string, init: RequestInit & { json?: unknown } = {}) => {
    const headers: Record<string, string> = {};
    if (init.json !== undefined) { headers["content-type"] = "application/json"; init.body = JSON.stringify(init.json); init.method ??= "POST"; }
    if (cookie) headers.cookie = cookie;
    const res = await fetch(base + p, { ...init, headers });
    const buf = Buffer.from(await res.arrayBuffer());
    const text = buf.toString();
    return { status: res.status, buf, body: (() => { try { return JSON.parse(text); } catch { return text; } })(), headers: res.headers };
  };
  return { db, server, call };
}

beforeAll(async () => {
  ctx = await boot();
  const r = await ctx.call("/api/admin/login", { method: "POST", json: { password: "password-lunga-123" } });
  cookie = r.headers.get("set-cookie")!.split(";")[0];
});
afterAll(() => { ctx.server.close(); });

describe("foto dei piatti", () => {
  it("le foto iniziali esistono nel repo e sono assegnate una volta sola", async () => {
    for (const f of [...Object.values(DEFAULT_PHOTOS), ...Object.values(MENU_PHOTOS)]) expect(existsSync(path.resolve(import.meta.dirname, "../client/public", "." + f)), f).toBe(true);
    const db = await makeTestDb(); await seedMenu(db);
    expect(await applyDefaultPhotos(db)).toBe(5 + Object.keys(MENU_PHOTOS).length);
    const [granchio] = await db.select().from(products).where(eq(products.name, "Granchio in pentola (piccante)"));
    expect(granchio.imageUrl).toBe("/photos/granchio-in-pentola.jpg");
    await db.update(products).set({ imageUrl: null }).where(eq(products.id, granchio.id)); // Gestione la toglie
    expect(await applyDefaultPhotos(db)).toBe(0);                                          // non viene rimessa
    expect((await db.select().from(products).where(eq(products.id, granchio.id)))[0].imageUrl).toBeNull();
  });
  it("con il menu ancora vuoto non fa nulla e riprova più tardi", async () => {
    const db = await makeTestDb();
    expect(await applyDefaultPhotos(db)).toBe(0);
    await seedMenu(db);
    expect(await applyDefaultPhotos(db)).toBe(5 + Object.keys(MENU_PHOTOS).length);
  });
  it("serve solo a Gestione: senza accesso il caricamento è rifiutato", async () => {
    const saved = cookie; cookie = "";
    const r = await ctx.call("/api/admin/images", { json: { data: JPEG.toString("base64") } });
    cookie = saved;
    expect(r.status).toBe(401);
  });
  it("carica una foto, la serve con cache lunga e la collega a un piatto", async () => {
    const up = await ctx.call("/api/admin/images", { json: { data: JPEG.toString("base64") } });
    expect(up.status).toBe(201); expect(up.body.url).toMatch(/^\/api\/images\/\d+$/);
    const img = await ctx.call(up.body.url);
    expect(img.status).toBe(200); expect(img.headers.get("content-type")).toBe("image/jpeg");
    expect(img.headers.get("cache-control")).toContain("immutable"); expect(img.buf.equals(JPEG)).toBe(true);
    const patch = await ctx.call("/api/admin/products/1", { method: "PATCH", json: { imageUrl: up.body.url } });
    expect(patch.status).toBe(200); expect(patch.body.imageUrl).toBe(up.body.url);
    const menu = await ctx.call("/api/menu");
    expect(menu.body.flatMap((c: any) => c.products).find((p: any) => p.id === 1).imageUrl).toBe(up.body.url);
  });
  it("sostituendo o togliendo la foto, quella caricata e non più usata viene eliminata", async () => {
    const up = await ctx.call("/api/admin/images", { json: { data: JPEG.toString("base64") } });
    await ctx.call("/api/admin/products/2", { method: "PATCH", json: { imageUrl: up.body.url } });
    expect((await ctx.call(up.body.url)).status).toBe(200);
    await ctx.call("/api/admin/products/2", { method: "PATCH", json: { imageUrl: null } });
    expect((await ctx.call(up.body.url)).status).toBe(404);
    const rows = await ctx.db.select({ id: images.id }).from(images);
    expect(rows.length).toBeGreaterThanOrEqual(1);
  });
  it("rifiuta file che non sono foto, foto troppo grandi e indirizzi non permessi", async () => {
    const txt = await ctx.call("/api/admin/images", { json: { data: Buffer.from("<script>alert(1)</script>".repeat(10)).toString("base64") } });
    expect(txt.status).toBe(400);
    const big = await ctx.call("/api/admin/images", { json: { data: Buffer.concat([JPEG, Buffer.alloc(1_600_000)]).toString("base64") } });
    expect(big.status).toBe(413);
    for (const bad of ["//evil.example/x.jpg", "javascript:alert(1)", "http://insicuro.example/x.jpg"]) {
      const r = await ctx.call("/api/admin/products/3", { method: "PATCH", json: { imageUrl: bad } });
      expect(r.status, bad).toBe(400);
    }
    expect((await ctx.call("/api/admin/products/3", { method: "PATCH", json: { imageUrl: "/photos/pollo-in-pentola.jpg" } })).status).toBe(200);
    expect((await ctx.call("/api/images/abc")).status).toBe(404);
  });
});

describe("ticket di cucina", () => {
  it("negli ordini per Gestione ogni piatto porta il nome cinese, se inserito", async () => {
    expect((await ctx.call("/api/admin/products/1", { method: "PATCH", json: { nameZh: "椒盐排骨" } })).status).toBe(200);
    const o = await ctx.call("/api/orders", { json: { idempotencyKey: crypto.randomUUID(), channel: "DINE_IN", tableNumber: "4", guests: 1, splitMode: "SHARED", privacyAccepted: true, items: [{ productId: 1, quantity: 2 }, { productId: 2, quantity: 1 }] } });
    expect(o.status).toBe(201);
    await ctx.call(`/api/orders/${o.body.id}/simulate-payment`, { json: { token: o.body.token, outcome: "success" } });
    const list = await ctx.call("/api/admin/orders?scope=open");
    const mine = list.body.find((x: any) => x.id === o.body.id);
    expect(mine.items[0]).toMatchObject({ quantity: 2, nameZh: "椒盐排骨" });
    expect(mine.items[1].nameZh).toBe("蒸素饺（4个）"); // nome cinese del menu iniziale
  });
});

describe("foto prese dal menu attuale", () => {
  it("ogni foto è collegata a un piatto che esiste nel menu", () => {
    for (const n of Object.keys(MENU_PHOTOS)) expect(ITEM_ZH[n], n).toBeTruthy();
  });
  it("chi ha già il menu con le prime 5 foto riceve le nuove senza perdere quelle esistenti", async () => {
    const db = await makeTestDb(); await seedMenu(db);
    await applyDefaultPhotos(db);
    const [granchio] = await db.select().from(products).where(eq(products.name, "Granchio in pentola (piccante)"));
    expect(granchio.imageUrl).toBe("/photos/granchio-in-pentola.jpg"); // la foto originale del locale resta
    const [edamame] = await db.select().from(products).where(eq(products.name, "Edamame"));
    expect(edamame.imageUrl).toBe(MENU_PHOTOS["Edamame"]);
  });
});

