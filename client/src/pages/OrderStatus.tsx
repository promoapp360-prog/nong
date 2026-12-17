import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { api, type AppConfig, type PublicOrder } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { clearStoredCart } from "@/lib/cart";
import { Brand, Footer, Page } from "@/components/Layout";

const STEPS = [["NEW", "Ricevuto"], ["PREPARING", "In preparazione"], ["READY", "Pronto"], ["COMPLETED", "Completato"]] as const;
const PAY = { PENDING: "In attesa", PAID: "Pagato", FAILED: "Non riuscito", REFUNDED: "Rimborsato" } as const;

export default function OrderStatus() {
  const { t, money, name, error: errText, dateTime } = useI18n();
  const { id } = useParams<{ id: string }>();
  const token = new URLSearchParams(window.location.search).get("t") ?? "";
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stop = false;
    const load = () => api<PublicOrder>(`/api/orders/${id}?t=${encodeURIComponent(token)}`).then(o => {
      if (stop) return; setOrder(o); if (o.paymentStatus === "PAID" || o.paymentProvider === "COUNTER") clearStoredCart();
    }).catch(e => { if (!stop) setError(errText(e)); });
    load(); api<AppConfig>("/api/config").then(setConfig).catch(() => {});
    const t = setInterval(load, 10000);
    return () => { stop = true; clearInterval(t); };
  }, [id, token]);

  const idx = order ? STEPS.findIndex(s => s[0] === order.status) : -1;
  const cancelled = order?.status === "CANCELLED";
  const waiting = order?.status === "AWAITING_PAYMENT";
  const phone = config?.settings.restaurant.phone;

  return (
    <>
      <Brand small />
      <Page narrow>
        {error && <p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
        {order && (
          <>
            <h2 className="mt-6 text-2xl font-bold">{t("Ordine n. {n}", { n: order.number })}</h2>
            <p className="text-black/70">{order.channel === "DINE_IN" ? t("Al tavolo") + " · " + t("Tavolo {n}", { n: order.tableNumber ?? "" }) : `${order.channel === "PICKUP" ? t("Asporto") : t("Consegna")} · ${dateTime(order.scheduledFor)}`}</p>

            {cancelled && <p role="status" className="mt-4 rounded-xl bg-red-50 p-4 text-red-800">{t("Ordine annullato")}{order.paymentStatus === "REFUNDED" ? t(": l'importo è stato rimborsato.") : "."}{phone ? t(" Per informazioni chiama il {phone}.", { phone }) : ""}</p>}
            {waiting && (
              <div role="status" className="mt-4 rounded-xl bg-gold/20 p-4">
                <p className="font-semibold">{t("In attesa del pagamento")}</p>
                <p className="text-sm">{t("L'ordine arriva in cucina solo dopo il pagamento.")}</p>
                <Link className="btn btn-primary mt-3 w-full" href={`/pagamento/${order.id}?t=${token}`}>{t("Completa il pagamento")}</Link>
              </div>
            )}
            {!cancelled && !waiting && (
              <ol className="mt-4 grid grid-cols-4 gap-1 text-center text-xs" aria-label={t("Stato dell'ordine")}>
                {STEPS.map(([k, label], i) => (
                  <li key={k} aria-current={i === idx ? "step" : undefined}>
                    <div className={`mx-auto mb-1 h-2 rounded-full ${i <= idx ? "bg-brand" : "bg-black/15"}`} />
                    <span className={i === idx ? "font-bold" : "text-black/60"}>{t(label)}</span>
                  </li>
                ))}
              </ol>
            )}
            {order.channel === "DINE_IN" && order.status === "READY" && <p role="status" className="mt-3 rounded-xl bg-gold/25 p-3 font-medium">{t("Il tuo ordine è pronto: lo portiamo al tavolo.")}</p>}

            <div className="card mt-4 space-y-2 p-4 text-sm">
              <ul>{order.items.map((i, n) => <li key={n} className="flex justify-between"><span>{i.quantity} × {name(i.name, i.nameEn, i.nameZh)}</span><span>{money(i.unitCents * i.quantity)}</span></li>)}</ul>
              {order.deliveryFeeCents > 0 && <p className="flex justify-between"><span>{t("Consegna")}</span><span>{money(order.deliveryFeeCents)}</span></p>}
              {order.coverCents > 0 && <p className="flex justify-between"><span>{t("Coperto ({n} × {price})", { n: order.coverCount, price: money(order.coverCents / order.coverCount) })}</span><span>{money(order.coverCents)}</span></p>}
              <p className="flex justify-between border-t border-black/10 pt-2 text-lg font-bold"><span>{t("Totale")}</span><span>{money(order.totalCents)}</span></p>
              {order.paymentProvider === "COUNTER" && order.paymentStatus !== "PAID"
                ? <p className="rounded-lg bg-gold/25 p-2 font-semibold">{t("Da pagare alla cassa prima di uscire.")}</p>
                : <p className="text-black/60">{t("Pagamento: {status}", { status: t(PAY[order.paymentStatus as keyof typeof PAY] ?? order.paymentStatus) })}{order.paymentProvider === "SIMULATED" ? t(" (simulato)") : ""}</p>}
              {order.address && <p>{t("Consegna a: {address}, {city}", { address: order.address, city: order.city ?? "" })}</p>}
              {order.notes && <p>{t("Note: {notes}", { notes: order.notes })}</p>}
            </div>
            <p className="mt-4 text-center text-sm text-black/60">{t("Questa pagina si aggiorna da sola. Conserva il link per seguire l'ordine.")}</p>
            <Link href="/menu" className="btn btn-ghost mt-3 w-full">{t("Torna al menu")}</Link>
          </>
        )}
      </Page>
      <Footer />
    </>
  );
}
