import { formatEUR } from "@shared/money";
import { timeIT } from "@/lib/api";

const dayIT = (iso: string) => new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "2-digit", timeZone: "Europe/Rome" }).format(new Date(iso));

export type TicketOrder = {
  id: string; number: number; channel: "PICKUP" | "DELIVERY" | "DINE_IN"; tableNumber: string | null; paymentStatus: string;
  customerName: string; phone: string; address: string | null; city: string | null; notes: string | null;
  scheduledFor: string; totalCents: number; paymentProvider?: string; coverCount?: number; personNo?: number | null; tableGuests?: number | null; tableMode?: string | null;
  items: { name: string; nameZh?: string | null; quantity: number }[];
};

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

/** Ticket di cucina per stampante da scontrino (80 mm), tutto in cinese: il cuoco legge solo il cinese.
 *  Se un piatto non ha ancora il nome cinese si stampa quello italiano (inserirlo da Admin → Menu). */
export function ticketHtml(o: TicketOrder) {
  const head = o.channel === "PICKUP" ? "自取" : o.channel === "DELIVERY" ? "外送" : `${esc(o.tableNumber ?? "")}号桌`;
  // Al tavolo: persone sedute e, se ognuno paga per sé, quale persona è (第2位 = seconda persona).
  const tableLine = o.channel !== "DINE_IN" ? "" : [o.tableGuests ? `${o.tableGuests}人` : "", o.tableMode === "SPLIT" && o.personNo ? `第${o.personNo}位` : "", o.tableMode === "SHARED" ? "一起" : ""].filter(Boolean).join(" · ");
  const when = o.channel === "DINE_IN" ? `下单 ${esc(timeIT(o.scheduledFor))}`
    : `${o.channel === "PICKUP" ? "取餐时间" : "送达时间"} <b>${esc(timeIT(o.scheduledFor))}</b> · ${esc(dayIT(o.scheduledFor))}`;
  const count = o.items.reduce((n, i) => n + i.quantity, 0);
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>#${o.number}</title><style>
@page{size:80mm auto;margin:0}
body{width:72mm;margin:2mm 4mm;font:16px/1.35 "Noto Sans SC","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",Arial,sans-serif;color:#000}
h1{font-size:34px;margin:0;text-align:center}
.num{font-size:30px;font-weight:800;text-align:center}
.when{text-align:center;font-size:18px}
hr{border:0;border-top:2px dashed #000;margin:6px 0}
.it{display:flex;gap:6px;margin:6px 0;align-items:baseline}.q{font-size:24px;font-weight:800;min-width:44px}
.zh{font-size:22px;font-weight:700}.it-name{font-size:13px}.small{font-size:14px}
</style></head><body>
<div class="num">#${o.number}</div><h1>${head}</h1>${tableLine ? `<div class="when"><b>${tableLine}</b></div>` : ""}<div class="when">${when}</div><hr>
${o.items.map(i => `<div class="it"><span class="q">${i.quantity}×</span><span>${i.nameZh ? `<div class="zh">${esc(i.nameZh)}</div>` : `<div class="zh">${esc(i.name)}</div><div class="it-name">（无中文名）</div>`}</span></div>`).join("")}
<div class="small">共 ${count} 份</div><hr>
${o.notes ? `<div><b>顾客备注：</b>${esc(o.notes)}</div><hr>` : ""}
${o.channel === "DINE_IN" ? "" : `<div>顾客：${esc(o.customerName)}</div><div><b>电话：${esc(o.phone)}</b></div>`}
${o.address ? `<div><b>地址：</b>${esc(o.address)}, ${esc(o.city ?? "")}</div>` : ""}
<div class="small" style="margin-top:6px">合计 ${esc(formatEUR(o.totalCents))} · ${o.paymentStatus === "PAID" ? "已付款" : o.paymentProvider === "COUNTER" ? "<b>收银台付款</b>" : "未付款"}</div>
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
