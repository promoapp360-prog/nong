import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const pub = (f: string) => path.join(root, "client/public", f);

describe("app installabile (PWA)", () => {
  const manifest = JSON.parse(readFileSync(pub("manifest.webmanifest"), "utf8"));
  it("il manifest ha i campi richiesti per l'installazione", () => {
    expect(manifest.name).toBeTruthy();
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBeTruthy();
    expect(manifest.theme_color).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });
  it("le icone esistono e includono 192, 512 e maskable", () => {
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toContain("192x192"); expect(sizes).toContain("512x512");
    expect(manifest.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true);
    for (const i of manifest.icons) expect(existsSync(pub(i.src.slice(1))), i.src).toBe(true);
    expect(existsSync(pub("icons/apple-touch-icon.png"))).toBe(true);
  });
  it("la pagina collega manifest e icona iPhone", () => {
    const html = readFileSync(path.join(root, "client/index.html"), "utf8");
    expect(html).toContain('rel="manifest"'); expect(html).toContain("apple-touch-icon");
  });
  it("il service worker non salva mai le chiamate /api", () => {
    const sw = readFileSync(pub("sw.js"), "utf8");
    expect(sw).toContain('startsWith("/api/")');
    expect(sw).toMatch(/req\.method !== "GET"/);
  });
  it("ogni build ha una versione nuova e l'aggiornamento parte solo con «Aggiorna»", () => {
    const sw = readFileSync(pub("sw.js"), "utf8");
    expect(sw).toContain("__BUILD__");
    expect(sw).toContain('"SKIP_WAITING"');
    expect(sw).not.toMatch(/install[\s\S]*?skipWaiting\(\)\)\)/);
    expect(JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).scripts.build).toContain("stamp-sw");
  });
  it("il footer ha il link all'area riservata e la home ha la sezione Chi siamo", () => {
    expect(readFileSync(path.join(root, "client/src/components/Layout.tsx"), "utf8")).toContain('href="/admin"');
    expect(readFileSync(path.join(root, "client/src/pages/Landing.tsx"), "utf8")).toContain('id="chi-siamo"');
  });
});
