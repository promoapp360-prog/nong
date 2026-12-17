// Dopo la build: scrive nel service worker un numero di versione nuovo, così le app installate vedono l'aggiornamento.
import { readFileSync, writeFileSync } from "node:fs";
const f = "dist/public/sw.js";
const build = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
writeFileSync(f, readFileSync(f, "utf8").replace("__BUILD__", build));
console.log("Service worker versione", build);
