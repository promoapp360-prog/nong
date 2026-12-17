import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { LangProvider } from "./lib/i18n";
import "./index.css";
import { registerServiceWorker } from "@/lib/sw";

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", registerServiceWorker);
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><LangProvider><App /></LangProvider></React.StrictMode>);
