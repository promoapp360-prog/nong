import { useEffect, useState } from "react";
import { api, type AppConfig } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Brand, Footer, Page } from "@/components/Layout";

export default function Privacy() {
  const { t } = useI18n();
  const [config, setConfig] = useState<AppConfig | null>(null);
  useEffect(() => { api<AppConfig>("/api/config").then(setConfig).catch(() => {}); }, []);
  const r = config?.settings.restaurant;
  const rows: [string, string][] = [
    ["Quali dati.", "Nome, telefono, email (facoltativa), indirizzo di consegna e note, che inserisci tu al momento dell'ordine."],
    ["Perché.", "Solo per ricevere, preparare, consegnare e farti seguire il tuo ordine e per assisterti in caso di problemi (base giuridica: esecuzione del contratto)."],
    ["Pagamento.", "Il pagamento avviene con carta tramite il fornitore di pagamenti; il locale non vede né conserva i dati della tua carta."],
    ["Conservazione e comunicazione.", "I dati non sono usati per pubblicità né ceduti a terzi, salvo i fornitori tecnici necessari al servizio (hosting e pagamenti). Sono conservati per il tempo richiesto dagli obblighi fiscali e di legge."],
    ["I tuoi diritti.", "Puoi chiedere accesso, rettifica o cancellazione dei dati e proporre reclamo al Garante per la protezione dei dati personali, contattando il titolare ai recapiti qui sopra."],
  ];
  return (
    <>
      <Brand small />
      <Page narrow>
        <article className="mt-6 space-y-3">
          <h2 className="text-2xl font-bold">{t("Informativa privacy")}</h2>
          <p><strong>{t("Titolare del trattamento:")}</strong> {r?.name || "Nong Jia Le"}{r?.address ? `, ${r.address}` : ""}{r?.phone ? ` · ${t("tel. {phone}", { phone: r.phone })}` : ""}.</p>
          {rows.map(([h, b]) => <p key={h}><strong>{t(h)}</strong> {t(b)}</p>)}
          <p className="text-sm text-black/60">{t("Questo sito usa solo il salvataggio locale sul tuo dispositivo per ricordare il carrello e i tuoi dati di contatto: nessun cookie di tracciamento o pubblicitario.")}</p>
        </article>
      </Page>
      <Footer />
    </>
  );
}
