// Registrazione del service worker e avviso «nuova versione disponibile».
type Listener = (ready: boolean) => void;
let waiting: ServiceWorker | null = null;
const listeners = new Set<Listener>();
const notify = () => listeners.forEach(l => l(!!waiting));

export function onUpdateReady(l: Listener) { listeners.add(l); l(!!waiting); return () => { listeners.delete(l); }; }

/** Attiva la nuova versione e ricarica la pagina. */
export function applyUpdate() {
  if (!waiting) { location.reload(); return; }
  waiting.postMessage("SKIP_WAITING");
}

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  let reloading = false;
  // Alla prima installazione non si ricarica nulla: solo quando si passa a una versione nuova.
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController && !reloading) { reloading = true; location.reload(); } });
  navigator.serviceWorker.register("/sw.js").then(reg => {
    const track = (sw: ServiceWorker | null) => {
      if (!sw) return;
      const check = () => { if (sw.state === "installed" && navigator.serviceWorker.controller) { waiting = sw; notify(); } };
      check(); sw.addEventListener("statechange", check);
    };
    track(reg.waiting);
    reg.addEventListener("updatefound", () => track(reg.installing));
    // Cerca aggiornamenti quando l'app torna in primo piano e ogni ora (è solo un piccolo file).
    const look = () => reg.update().catch(() => {});
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") look(); });
    setInterval(look, 60 * 60 * 1000);
  }).catch(() => { /* l'app funziona anche senza */ });
}
