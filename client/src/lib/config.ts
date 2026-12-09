import { useEffect, useState } from "react";
import { api, type AppConfig } from "@/lib/api";

// Impostazioni pubbliche del locale, caricate una volta sola e condivise tra header e pagine.
let cached: Promise<AppConfig> | null = null;
export function useSiteConfig() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  useEffect(() => {
    let alive = true;
    cached ??= api<AppConfig>("/api/config");
    cached.then(c => { if (alive) setConfig(c); }).catch(() => { cached = null; });
    return () => { alive = false; };
  }, []);
  return config;
}
