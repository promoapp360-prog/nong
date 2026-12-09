import { useEffect, useState } from "react";
import { api, type AppConfig } from "@/lib/api";
import { Brand, Footer, Page } from "@/components/Layout";

export default function Privacy() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  useEffect(() => { api<AppConfig>("/api/config").then(setConfig).catch(() => {}); }, []);
  const r = config?.settings.restaurant;
  return (
    <>
      <Brand small />
      <Page narrow>
        <article className="prose mt-6 space-y-3">
          <h2 className="text-2xl font-bold">Informativa privacy</h2>
          <p><strong>Titolare del trattamento:</strong> {r?.name || "Nong Jia Le"}{r?.address ? `, ${r.address}` : ""}{r?.phone ? ` · tel. ${r.phone}` : ""}.</p>
          <p><strong>Quali dati.</strong> Nome, telefono, email (facoltativa), indirizzo di consegna e note, che inserisci tu al momento dell'ordine.</p>
          <p><strong>Perché.</strong> Solo per ricevere, preparare, consegnare e farti seguire il tuo ordine e per assisterti in caso di problemi (base giuridica: esecuzione del contratto).</p>
          <p><strong>Pagamento.</strong> Il pagamento avviene con carta tramite il fornitore di pagamenti; il locale non vede né conserva i dati della tua carta.</p>
          <p><strong>Conservazione e comunicazione.</strong> I dati non sono usati per pubblicità né ceduti a terzi, salvo i fornitori tecnici necessari al servizio (hosting e pagamenti). Sono conservati per il tempo richiesto dagli obblighi fiscali e di legge.</p>
          <p><strong>I tuoi diritti.</strong> Puoi chiedere accesso, rettifica o cancellazione dei dati e proporre reclamo al Garante per la protezione dei dati personali, contattando il titolare ai recapiti qui sopra.</p>
          <p className="text-sm text-black/60">Questo sito usa solo il salvataggio locale sul tuo dispositivo per ricordare il carrello e i tuoi dati di contatto: nessun cookie di tracciamento o pubblicitario.</p>
        </article>
      </Page>
      <Footer />
    </>
  );
}
