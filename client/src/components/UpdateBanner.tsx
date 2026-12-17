import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { applyUpdate, onUpdateReady } from "@/lib/sw";

/** Barra in basso quando è uscita una nuova versione dell'app. */
export default function UpdateBanner() {
  const { t } = useI18n();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => onUpdateReady(setReady), []);
  if (!ready) return null;
  return (
    <div role="status" className="fixed inset-x-3 bottom-[max(.75rem,env(safe-area-inset-bottom))] z-[60] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink p-3 pl-4 text-white shadow-2xl">
      <span className="flex-1 text-sm font-medium">{t("È disponibile una nuova versione dell'app.")}</span>
      <button className="btn !bg-gold !py-2 !text-ink !font-bold" disabled={busy} onClick={() => { setBusy(true); applyUpdate(); }}>{t("Aggiorna")}</button>
    </div>
  );
}
