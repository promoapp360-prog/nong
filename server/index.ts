import express from "express";
import session from "express-session";
import connectPg from "connect-pg-simple";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import { createApp } from "./app";
import { createPgDb } from "./db";
import { loadPaymentConfig } from "./payments";

const isProd = process.env.NODE_ENV === "production";
const { db, pool } = createPgDb();
const payments = loadPaymentConfig();

const secret = process.env.SESSION_SECRET;
if (isProd && (!secret || secret.length < 16)) throw new Error("Imposta SESSION_SECRET (almeno 16 caratteri) nei Secrets.");

const PgStore = connectPg(session);
const app = createApp({
  db, payments, sessionSecret: secret || "dev-only-secret-change-me", secureCookies: isProd,
  sessionStore: new PgStore({ pool, tableName: "user_sessions", createTableIfMissing: true }),
});

const server = http.createServer(app);

if (isProd) {
  const dir = path.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(dir)) throw new Error("Cartella dist/public mancante: esegui `npm run build`.");
  app.use(express.static(dir, {
    index: false, maxAge: "1h",
    // Il service worker e il manifest vanno sempre riletti, così gli aggiornamenti arrivano subito.
    setHeaders: (res, file) => { if (/(sw\.js|manifest\.webmanifest)$/.test(file)) res.setHeader("Cache-Control", "no-cache"); },
  }));
  app.get("*", (_req, res) => res.sendFile(path.join(dir, "index.html")));
} else {
  // Sviluppo: Vite gira come middleware dentro Express, così si espone una sola porta.
  const { createServer } = await import("vite");
  const vite = await createServer({ configFile: path.resolve(process.cwd(), "vite.config.ts"), server: { middlewareMode: true, hmr: { server }, allowedHosts: true }, appType: "spa" });
  app.use(vite.middlewares);
}

const port = Number(process.env.PORT) || 5000;
server.listen(port, "0.0.0.0", () => console.log(`Nong Jia Le in ascolto su 0.0.0.0:${port} (pagamenti: ${payments.mode})`));
