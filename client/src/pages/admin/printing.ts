import { formatEUR } from "@shared/money";
import { timeIT } from "@/lib/api";

const dayIT = (iso: string) => new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", timeZone: "Europe/Rome" }).format(new Date(iso));

export type TicketOrder = {
  id: string; number: number; channel: "PICKUP" | "DELIVERY" | "DINE_IN"; tableNumber: string | null; paymentStatus: string;
  customerName: string; phone: string; address: string | null; city: string | null; notes: string | null;
  scheduledFor: string; totalCents: number; items: { name: string; nameZh?: string | null; quantity: number }[];
};

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

/** Ticket di cucina per stampante da scontrino (80 mm), con le parole chiave anche in cinese. */
export function ticketHtml(o: TicketOrder) {
  const head = o.channel === "PICKUP" ? "自取 ASPORTO" : o.channel === "DELIVERY" ? "外送 CONSEGNA" : `桌 ${esc(o.tableNumber ?? "")} TAVOLO ${esc(o.tableNumber ?? "")}`;
  const when = o.channel === "DINE_IN" ? `${esc(timeIT(o.scheduledFor))}` : `时间 ORE <b>${esc(timeIT(o.scheduledFor))}</b> · ${esc(dayIT(o.scheduledFor))}`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>#${o.number}</title><style>
@page{size:80mm auto;margin:0}
body{width:72mm;margin:2mm 4mm;font:15px/1.3 "Noto Sans SC","PingFang SC","Microsoft YaHei",Arial,sans-serif;color:#000}
h1{font-size:26px;margin:0 0 2px;text-align:center}
.num{font-size:34px;font-weight:800;text-align:center}
.when{text-align:center;font-size:17px}
hr{border:0;border-top:2px dashed #000;margin:6px 0}
.it{display:flex;gap:6px;margin:5px 0}.q{font-size:22px;font-weight:800;min-width:42px}
.zh{font-size:20px;font-weight:700}.small{font-size:13px}
</style></head><body>
<div class="num">#${o.number}</div><h1>${head}</h1><div class="when">${when}</div><hr>
${o.items.map(i => `<div class="it"><span class="q">${i.quantity}×</span><span>${i.nameZh ? `<div class="zh">${esc(i.nameZh)}</div>` : ""}<div>${esc(i.name)}</div></span></div>`).join("")}<hr>
${o.notes ? `<div><b>备注 NOTE:</b> ${esc(o.notes)}</div><hr>` : ""}
${o.channel === "DINE_IN" ? "" : `<div>${esc(o.customerName)}</div><div><b>电话 ${esc(o.phone)}</b></div>`}
${o.address ? `<div><b>地址</b> ${esc(o.address)}, ${esc(o.city ?? "")}</div>` : ""}
<div class="small" style="margin-top:6px">合计 Totale ${esc(formatEUR(o.totalCents))} · ${o.paymentStatus === "PAID" ? "已付款 PAGATO" : "未付款 DA PAGARE"}</div>
</body></html>`;
}

/** Stampa senza aprire finestre (funziona anche in automatico, senza un tocco sullo schermo). */
export function printTicket(o: TicketOrder) {
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(f);
  const d = f.contentDocument!; d.open(); d.write(ticketHtml(o)); d.close();
  const go = () => { try { f.contentWindow!.focus(); f.contentWindow!.print(); } finally { setTimeout(() => f.remove(), 60_000); } };
  // aspetta i caratteri prima di stampare
  (d.fonts?.ready ?? Promise.resolve()).then(() => setTimeout(go, 150));
}

/** Ordini già stampati su questo tablet: evita doppie stampe dopo un ricaricamento della pagina. */
const KEY = "nong-printed-v1";
export function printedIds(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch { return new Set(); }
}
export function markPrinted(ids: Iterable<string>) {
  const all = [...printedIds(), ...ids];
  try { localStorage.setItem(KEY, JSON.stringify([...new Set(all)].slice(-300))); } catch { /* memoria non disponibile */ }
}
