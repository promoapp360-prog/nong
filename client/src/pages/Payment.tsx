import { useEffect, useState } from "react";
import { useLocation, useParams } from "wouter";
import { api, type AppConfig, type PublicOrder } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Brand, Footer, Page } from "@/components/Layout";

export default function Payment() {
  const { t, money, name, error: errText, dateTime } = useI18n();
  const { id } = useParams<{ id: string }>();
  const token = new URLSearchParams(window.location.search).get("t") ?? "";
  const cancelled = new URLSearchParams(window.location.search).has("annullato");
  const [, go] = useLocation();
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [msg, setMsg] = useState(cancelled ? t("Pagamento annullato. Puoi riprovare.") : "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<PublicOrder>(`/api/orders/${id}?t=${encodeURIComponent(token)}`).then(setOrder).catch(e => setMsg(errText(e)));
    api<AppConfig>("/api/config").then(setConfig).catch(() => {});
  }, [id, token]);

  useEffect(() => { if (order && order.paymentStatus === "PAID") go(`/ordine/${id}?t=${token}`, { replace: true }); }, [order]); // eslint-disable-line react-hooks/exhaustive-deps

  async function simulate(outcome: "success" | "failure") {
    setBusy(true); setMsg("");
    try {
      await api(`/api/orders/${id}/simulate-payment?t=${encodeURIComponent(token)}`, { json: { outcome } });
      go(`/ordine/${id}?t=${token}`);
    } catch (e) { setMsg(e instanceof Error && "status" in e ? errText(e) : t("Errore di connessione.")); }
    setBusy(false);
  }

  const expired = order && order.status !== "AWAITING_PAYMENT" && order.paymentStatus !== "PAID";
  return (
    <>
      <Brand small />
      <Page narrow>
        <h2 className="mt-6 text-2xl font-bold">{t("Pagamento")}</h2>
        {msg && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-red-800">{msg}</p>}
        {order && (
          <div className="card mt-4 space-y-2 p-4">
            <p className="text-sm text-black/60">{t("Ordine n. {n}", { n: order.number })} · {order.channel === "DINE_IN" ? t("Tavolo {n}", { n: order.tableNumber ?? "" }) : `${order.channel === "PICKUP" ? t("asporto") : t("consegna")} ${dateTime(order.scheduledFor)}`}</p>
            <ul className="text-sm">{order.items.map((i, n) => <li key={n}>{i.quantity} × {name(i.name, i.nameEn, i.nameZh)}</li>)}</ul>
            {order.deliveryFeeCents > 0 && <p className="text-sm">{t("Consegna: {fee}", { fee: money(order.deliveryFeeCents) })}</p>}
            {order.coverCents > 0 && <p className="text-sm">{t("Coperto ({n} × {price})", { n: order.coverCount, price: money(order.coverCents / order.coverCount) })}: {money(order.coverCents)}</p>}
            <p className="border-t border-black/10 pt-2 text-xl font-bold">{t("Totale {total}", { total: money(order.totalCents) })}</p>
          </div>
        )}
        {expired && <p className="mt-4 rounded-xl bg-gold/20 p-3">{t("Questo ordine è scaduto o è stato annullato.")} <a className="underline" href="/menu">{t("Torna al menu")}</a>{t(" per rifarlo.")}</p>}
        {order && !expired && order.paymentProvider === "SIMULATED" && (
          <div className="mt-4 rounded-2xl border-2 border-dashed border-gold p-4">
            <p className="font-semibold">{t("Pagamento di prova")}</p>
            <p className="mt-1 text-sm text-black/70">{t("Nessun dato di carta viene richiesto e nessun importo viene addebitato. Scegli l'esito da simulare.")}</p>
            <div className="mt-3 grid gap-2">
              <button className="btn btn-primary" disabled={busy} onClick={() => simulate("success")}>{t("Simula pagamento riuscito")}</button>
              <button className="btn btn-ghost" disabled={busy} onClick={() => simulate("failure")}>{t("Simula carta rifiutata")}</button>
            </div>
          </div>
        )}
        {order && !expired && order.paymentProvider === "STRIPE" && order.paymentUrl && (
          <a className="btn btn-primary mt-4 w-full" href={order.paymentUrl}>{t("Vai al pagamento sicuro con carta")}</a>
        )}
      </Page>
      <Footer />
    </>
  );
}
