import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { EN, EN_ERR } from "../client/src/lib/i18n";
import { WEEKDAYS } from "../shared/settings";

const root = path.resolve(import.meta.dirname, "..");
const walk = (dir: string): string[] => readdirSync(dir).flatMap(f => {
  const p = path.join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p];
});
// L'area di gestione resta solo in italiano.
const clientFiles = walk(path.join(root, "client/src")).filter(f => /\.tsx?$/.test(f) && !f.endsWith("Admin.tsx") && !f.endsWith("i18n.tsx"));
const unescape = (s: string) => s.replace(/\\(["'\\])/g, "$1");

describe("sito in inglese", () => {
  it("ogni testo passato a t(\"…\") ha la traduzione inglese", () => {
    const missing: string[] = [];
    let found = 0;
    for (const f of clientFiles) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) { found++; const k = unescape(m[1]); if (!EN[k]) missing.push(`${path.basename(f)}: ${k}`); }
    }
    expect(found).toBeGreaterThan(80);
    expect(missing).toEqual([]);
  });
  it("sono tradotti anche i testi passati in modo indiretto (stati, pagamenti, informativa)", () => {
    const status = readFileSync(path.join(root, "client/src/pages/OrderStatus.tsx"), "utf8");
    const privacy = readFileSync(path.join(root, "client/src/pages/Privacy.tsx"), "utf8");
    const keys = [
      ...[...status.matchAll(/\["(?:NEW|PREPARING|READY|COMPLETED)", "([^"]+)"\]/g)].map(m => m[1]),
      ...[...status.matchAll(/(?:PENDING|PAID|FAILED|REFUNDED): "([^"]+)"/g)].map(m => m[1]),
      ...[...privacy.matchAll(/\["((?:[^"\\]|\\.)*)", "((?:[^"\\]|\\.)*)"\]/g)].flatMap(m => [unescape(m[1]), unescape(m[2])]),
    ];
    const landing = readFileSync(path.join(root, "client/src/pages/Landing.tsx"), "utf8");
    const menu = readFileSync(path.join(root, "client/src/pages/Menu.tsx"), "utf8");
    const checkout = readFileSync(path.join(root, "client/src/components/Checkout.tsx"), "utf8");
    keys.push(...WEEKDAYS,
      ...[...landing.matchAll(/\["((?:[^"\\]|\\.)*)", "((?:[^"\\]|\\.)*)"\]/g)].flatMap(m => [unescape(m[1]), unescape(m[2])]),
      ...[...landing.matchAll(/\(\[((?:"[^"]+"(?:, )?)+)\] as const\)/g)].flatMap(m => [...m[1].matchAll(/"([^"]+)"/g)].map(x => x[1])),
      ...[...[menu, checkout].flatMap(f => [...f.matchAll(/MODE_LABEL: Record<Mode, string> = \{([^}]+)\}/g)])].flatMap(m => [...m[1].matchAll(/"([^"]+)"/g)].map(x => x[1])));
    expect(keys.length).toBeGreaterThanOrEqual(30);
    for (const k of keys) expect(EN[k], k).toBeTruthy();
  });
  it("i segnaposto {nome} sono gli stessi in italiano e in inglese", () => {
    for (const [it, en] of Object.entries(EN)) expect((en.match(/\{\w+\}/g) ?? []).sort(), it).toEqual((it.match(/\{\w+\}/g) ?? []).sort());
  });
  it("ogni errore del server rivolto al cliente ha il testo inglese", () => {
    const server = ["app.ts", "services.ts"].map(f => readFileSync(path.join(root, "server", f), "utf8")).join("\n");
    const codes = new Set<string>();
    for (const m of server.matchAll(/HttpError\(\d+,[^;]*?,\s*"([a-z_]+)"/g)) codes.add(m[1]);
    for (const m of server.matchAll(/code: "([a-z_]+)"/g)) codes.add(m[1]);
    for (const m of server.matchAll(/\? "(pickup_off|delivery_off)" : "(pickup_off|delivery_off)"/g)) { codes.add(m[1]); codes.add(m[2]); }
    expect(codes.size).toBeGreaterThanOrEqual(10);
    for (const c of codes) expect(EN_ERR[c], c).toBeTruthy();
    expect(EN_ERR.min_order({ min: 1500 }, c => `€${c / 100}`)).toContain("€15");
  });
});

describe("sito in cinese", async () => {
  const { ZH, ZH_ERR } = await import("../client/src/lib/i18n-zh");
  const { ITEM_ZH, CATEGORY_ZH } = await import("../shared/menu-zh");
  const { MENU } = await import("../shared/menu-data");
  it("ogni testo tradotto in inglese esiste anche in cinese, con gli stessi segnaposto", () => {
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(",");
    for (const k of Object.keys(EN)) { expect(ZH[k], k).toBeTruthy(); expect(ph(ZH[k]), k).toBe(ph(k)); }
  });
  it("ogni errore per il cliente ha il testo cinese", () => {
    for (const c of Object.keys(EN_ERR)) expect(ZH_ERR[c], c).toBeTruthy();
  });
  it("ogni categoria e ogni piatto del menu iniziale ha il nome cinese", () => {
    for (const c of MENU) { expect(CATEGORY_ZH[c.name], c.name).toBeTruthy(); for (const [n] of c.items) expect(ITEM_ZH[n], n).toBeTruthy(); }
  });
});
