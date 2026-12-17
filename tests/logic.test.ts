import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { romeParts, romeToDate, addDays } from "@shared/time";
import { slotsForDate, isValidSlot } from "@shared/slots";
import { DEFAULT_SETTINGS } from "@shared/settings";
import { MENU, slugify } from "@shared/menu-data";
import { CATEGORY_EN, ITEM_EN } from "@shared/menu-en";
import { orderInputSchema } from "@shared/order";
import { verifyStripeSignature, loadPaymentConfig } from "../server/payments";

describe("fuso orario Europe/Rome", () => {
  it("converte l'ora di Roma in UTC con ora solare e legale", () => {
    expect(romeToDate("2026-12-10", "19:30").toISOString()).toBe("2026-12-10T18:30:00.000Z");
    expect(romeToDate("2026-07-10", "19:30").toISOString()).toBe("2026-07-10T17:30:00.000Z");
  });
  it("gestisce il giorno del cambio ora (29/03/2026, +1h dalle 02:00)", () => {
    expect(romeToDate("2026-03-29", "12:00").toISOString()).toBe("2026-03-29T10:00:00.000Z");
    expect(romeToDate("2026-03-28", "12:00").toISOString()).toBe("2026-03-28T11:00:00.000Z");
  });
  it("romeParts restituisce data, giorno e minuti locali", () => {
    const p = romeParts(new Date("2026-12-09T23:30:00Z")); // 00:30 del 10/12 a Roma
    expect(p.date).toBe("2026-12-10"); expect(p.weekday).toBe(4); expect(p.minutes).toBe(30);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("fasce orarie", () => {
  const S = { ...DEFAULT_SETTINGS, pickupFrom: "" }; // regole generali, senza il limite «asporto dalle 17:30»
  const now = new Date("2026-12-09T09:00:00Z"); // 10:00 a Roma
  it("rispetta preavviso, chiusura e capienza", () => {
    const slots = slotsForDate(S, "PICKUP", "2026-12-09", now, new Map());
    expect(slots[0].time).toBe("12:00");
    expect(slots.find(s => s.time === "12:00")?.available).toBe(true);   // 10:00 + 25 min < 12:00
    expect(slots.at(-1)!.time).toBe("23:15");                              // l'ultima parte 15 min prima delle 23:30
    expect(slots.some(s => s.time === "15:00")).toBe(false);               // pausa pomeridiana
    const full = new Map([[romeToDate("2026-12-09", "12:00").toISOString(), 6]]);
    expect(slotsForDate(S, "PICKUP", "2026-12-09", now, full).find(s => s.time === "12:00")).toMatchObject({ available: false, reason: "full" });
  });
  it("la consegna richiede più preavviso del ritiro", () => {
    const late = new Date("2026-12-09T10:40:00Z"); // 11:40 a Roma
    const pick = slotsForDate(S, "PICKUP", "2026-12-09", late, new Map()).find(s => s.time === "12:15");
    const del = slotsForDate(S, "DELIVERY", "2026-12-09", late, new Map()).find(s => s.time === "12:15");
    expect(pick?.available).toBe(true); expect(del).toMatchObject({ available: false, reason: "past" });
  });
  it("l'asporto si ritira solo dalle 17:30 fino alla chiusura; la consegna segue gli orari di apertura", () => {
    const pick = slotsForDate(DEFAULT_SETTINGS, "PICKUP", "2026-12-09", now, new Map());
    expect(pick[0].time).toBe("17:30"); expect(pick.at(-1)!.time).toBe("23:15");
    expect(pick.some(x => x.time === "12:00")).toBe(false);
    const del = slotsForDate(DEFAULT_SETTINGS, "DELIVERY", "2026-12-09", now, new Map());
    expect(del[0].time).toBe("12:00"); expect(del.some(x => x.time === "17:30")).toBe(false);
  });
  it("un giorno chiuso non ha fasce e un orario inventato è rifiutato", () => {
    const s = { ...S, hours: S.hours.map((h, i) => i === 1 ? [] : h) };
    expect(slotsForDate(s, "PICKUP", "2026-12-14", now, new Map())).toEqual([]); // lunedì
    expect(isValidSlot(S, "PICKUP", romeToDate("2026-12-09", "12:07"), now, new Map())).toBe(false);
  });
});

describe("menu", () => {
  const all = MENU.flatMap(c => c.items);
  it("ha prezzi validi e nessun nome duplicato nella stessa categoria", () => {
    expect(all.length).toBeGreaterThan(150);
    for (const [name, price] of all) { expect(name.length).toBeGreaterThan(2); expect(price).toBeGreaterThan(0); expect(Math.round(price * 100) / 100).toBe(price); }
    for (const c of MENU) expect(new Set(c.items.map(i => i[0])).size).toBe(c.items.length);
    expect(new Set(MENU.map(c => slugify(c.name))).size).toBe(MENU.length);
  });
  it("non contiene il coperto e ha 6 piatti 'Scelto per te'", () => {
    expect(all.some(i => /coperto/i.test(i[0]))).toBe(false);
    expect(all.filter(i => i[2])).toHaveLength(6);
  });
});

describe("menu in inglese", () => {
  it("ogni categoria e ogni piatto ha la traduzione, e non ce ne sono di orfane", () => {
    for (const c of MENU) { expect(CATEGORY_EN[c.name], c.name).toBeTruthy(); for (const [n] of c.items) expect(ITEM_EN[n], n).toBeTruthy(); }
    const names = new Set(MENU.flatMap(c => c.items.map(i => i[0])));
    for (const k of Object.keys(ITEM_EN)) expect(names.has(k), `traduzione orfana: ${k}`).toBe(true);
    for (const k of Object.keys(CATEGORY_EN)) expect(MENU.some(c => c.name === k), k).toBe(true);
  });
  it("le traduzioni non contengono parole italiane tipiche rimaste per errore", () => {
    for (const [it, en] of Object.entries(ITEM_EN)) if (it !== en) expect(en, en).not.toMatch(/\b(con|alla|alle|di|gamberi|pollo|manzo|maiale|riso|pesce)\b/i);
  });
});

describe("validazione ordine", () => {
  const base = { idempotencyKey: "abcdefgh12", channel: "PICKUP", customerName: "Mario Rossi", phone: "+39 333 1234567",
    scheduledFor: "2026-12-09T18:00:00.000Z", privacyAccepted: true, items: [{ productId: 1, quantity: 2 }] };
  it("accetta un ritiro e richiede indirizzo per la consegna", () => {
    expect(orderInputSchema.safeParse(base).success).toBe(true);
    expect(orderInputSchema.safeParse({ ...base, channel: "DELIVERY" }).success).toBe(false);
    expect(orderInputSchema.safeParse({ ...base, channel: "DELIVERY", address: "Via Roma 1", city: "Milano" }).success).toBe(true);
  });
  it("rifiuta privacy non accettata, carrello vuoto e quantità eccessive", () => {
    expect(orderInputSchema.safeParse({ ...base, privacyAccepted: false }).success).toBe(false);
    expect(orderInputSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(orderInputSchema.safeParse({ ...base, items: [{ productId: 1, quantity: 99 }] }).success).toBe(false);
  });
});

describe("firma webhook Stripe", () => {
  const secret = "whsec_test"; const body = '{"id":"evt_1"}'; const t = 1_800_000_000;
  const sig = (ts: number, b = body, s = secret) => `t=${ts},v1=${createHmac("sha256", s).update(`${ts}.${b}`).digest("hex")}`;
  it("accetta una firma valida", () => expect(verifyStripeSignature(body, sig(t), secret, t + 10)).toBe(true));
  it("rifiuta firma errata, corpo alterato, segreto diverso, assente o scaduta", () => {
    expect(verifyStripeSignature(body, `t=${t},v1=${"0".repeat(64)}`, secret, t)).toBe(false);
    expect(verifyStripeSignature(body + " ", sig(t), secret, t)).toBe(false);
    expect(verifyStripeSignature(body, sig(t, body, "altro"), secret, t)).toBe(false);
    expect(verifyStripeSignature(body, undefined, secret, t)).toBe(false);
    expect(verifyStripeSignature(body, sig(t), secret, t + 1000)).toBe(false);
  });
});

describe("configurazione pagamenti", () => {
  it("è simulato di default e Stripe richiede tutti i Secrets", () => {
    expect(loadPaymentConfig({} as any).mode).toBe("simulated");
    expect(() => loadPaymentConfig({ PAYMENTS_MODE: "stripe" } as any)).toThrow();
    expect(() => loadPaymentConfig({ PAYMENTS_MODE: "stripe", STRIPE_SECRET_KEY: "sk_test_x", STRIPE_WEBHOOK_SECRET: "whsec_x", PUBLIC_BASE_URL: "http://x" } as any)).toThrow();
    expect(loadPaymentConfig({ PAYMENTS_MODE: "stripe", STRIPE_SECRET_KEY: "sk_test_x", STRIPE_WEBHOOK_SECRET: "whsec_x", PUBLIC_BASE_URL: "https://x.it/" } as any))
      .toMatchObject({ mode: "stripe", baseUrl: "https://x.it" });
  });
});
