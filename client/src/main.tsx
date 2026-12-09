import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { LangProvider } from "./lib/i18n";
import "./index.css";

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => { /* l'app funziona anche senza */ }); });
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><LangProvider><App /></LangProvider></React.StrictMode>);
