import { useCallback, useEffect, useState } from "react";
import { formatEUR } from "@shared/money";
import qrcode from "qrcode-generator";
import type { Settings } from "@shared/settings";
import { api } from "@/lib/api";

const qrSvg = (url: string) => { const q = qrcode(0, "M"); q.addData(url); q.make(); return q.createSvgTag({ scalable: true, margin: 0 }); };
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export default function Tables() {
  const [s, setS] = useState<Settings | null>(null);
  const [site, setSite] = useState(window.location.origin);
  const [msg, setMsg] = useState("");
  useEffect(() => { api<Settings>("/api/admin/settings").then(setS).catch(e => setMsg(e.message)); }, []);
  const clean = site.trim().replace(/\/+$/, "");
  const valid = /^https?:\/\/[^\s/]+/.test(clean);
  const tables = s?.tableNumbers ?? [];
  if (!s) return <p>{msg || "Caricamento…"}</p>;
  const link = (n: string) => `${clean}/menu?tavolo=${n}`;

  function print(only?: string) {
    const w = window.open("", "_blank"); if (!w) { alert("Consenti i pop-up per stampare."); return; }
    const list = only ? [only] : tables;
    w.document.write(`<html><head><title>QR tavoli</title><style>
      body{font-family:Georgia,serif;margin:0}
      .g{display:grid;grid-template-columns:repeat(2,1fr);gap:0}
      .c{box-sizing:border-box;height:49vh;border:1px dashed #999;padding:18px;text-align:center;page-break-inside:avoid;display:flex;flex-direction:column;align-items:center;justify-content:center}
      .c svg{width:62%;max-width:300px;height:auto}.n{font-size:54px;font-weight:bold;margin:6px 0}.r{font-size:20px;letter-spacing:.15em;color:#A3141C}.h{font:16px sans-serif;margin-top:8px}
      @media print{.c{height:48vh}}</style></head><body><div class="g">
      ${list.map(n => `<div class="c"><div class="r">${esc((s!.restaurant.name || "NONG JIA LE").toUpperCase())}</div><div class="n">Tavolo ${n}</div>${qrSvg(link(n))}<div class="h">Inquadra il codice per ordinare · 扫码点餐<br><i>Scan to order</i></div></div>`).join("")}
      </div></body></html>`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
  }

  return (
    <section>
      <OpenTables />
      <div className="card mt-4 space-y-3 p-4">
        <h3 className="font-bold">QR dei tavoli</h3>
        <p className="text-sm text-black/70">Ogni tavolo ha il suo codice: il cliente lo inquadra e il numero del tavolo è già scelto. I numeri dei tavoli, il coperto e l'attivazione si cambiano da «Impostazioni».</p>
        {!s.dineInEnabled && <p role="status" className="rounded bg-gold/25 p-2 text-sm">Gli ordini al tavolo sono spenti: i QR non funzionano finché non li attivi in «Impostazioni».</p>}
        <div><label className="label" htmlFor="t-site">Indirizzo del sito scritto nel QR</label>
          <input id="t-site" className="input" value={site} onChange={e => setSite(e.target.value)} inputMode="url" />
          <p className="mt-1 text-xs text-black/55">Usa l'indirizzo definitivo del sito prima di stampare: se in seguito cambia, i QR vanno ristampati.</p>
          {!valid && <p role="alert" className="mt-1 text-sm text-red-700">Inserisci un indirizzo completo, per esempio https://www.nongjiale.it</p>}
        </div>
        <button className="btn btn-primary" disabled={!valid} onClick={() => print()}>Stampa tutti i QR ({tables.length})</button>
      </div>
      {valid && (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {tables.map(n => (
            <li key={n} className="card p-3 text-center">
              <p className="font-bold">Tavolo {n}</p>
              <div className="mx-auto my-2 w-28" dangerouslySetInnerHTML={{ __html: qrSvg(link(n)) }} />
              <button className="btn btn-ghost !px-3 !py-1 text-sm" onClick={() => print(n)}>Stampa</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type OpenTable = { id: number; tableNumber: string; guests: number; mode: "SHARED" | "SPLIT"; openedAt: string; orders: number; paidCents: number; counterCents: number; covers: number };

/** Tavoli aperti adesso: persone, ordini, quanto è già pagato e quanto resta da incassare alla cassa. */
function OpenTables() {
  const [list, setList] = useState<OpenTable[] | null>(null);
  const [msg, setMsg] = useState("");
  const load = useCallback(() => api<OpenTable[]>("/api/admin/tables").then(setList).catch(e => setMsg(e.message)), []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  const hhmm = (iso: string) => new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(new Date(iso));
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold">Tavoli aperti 已开桌</h3>
        <button className="btn btn-ghost !px-3 !py-1 text-sm" onClick={load}>Aggiorna</button>
      </div>
      {msg && <p role="alert" className="mt-2 text-sm text-red-700">{msg}</p>}
      {!list ? <p className="mt-2 text-sm text-black/60">Caricamento…</p> : list.length === 0 ? (
        <p className="mt-2 text-sm text-black/60">Nessun tavolo aperto. Un tavolo si apre quando un cliente ordina dal QR e si chiude da solo dopo 4 ore.</p>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map(t => (
            <li key={t.id} className="rounded-xl border border-black/10 p-3">
              <p className="text-lg font-bold">Tavolo {t.tableNumber} <span className="text-sm font-normal text-black/60">· dalle {hhmm(t.openedAt)}</span></p>
              <p className="text-sm">{t.guests} persone · {t.mode === "SHARED" ? "paga il capotavola" : "ognuno per sé"}</p>
              <p className="text-sm text-black/70">{t.orders} ordini · coperti {t.covers}/{t.guests}</p>
              <p className="mt-1 text-sm">Pagato online: <b>{formatEUR(t.paidCents)}</b>{t.counterCents > 0 && <> · Da incassare: <b className="text-brand">{formatEUR(t.counterCents)}</b></>}</p>
              <button className="btn btn-ghost mt-2 !py-1.5 text-sm" onClick={async () => {
                if (!confirm(`Liberare il tavolo ${t.tableNumber}? I prossimi clienti ripartiranno da «Quanti siete?».`)) return;
                try { await api(`/api/admin/tables/${t.id}/close`, { json: {} }); load(); } catch (e) { setMsg((e as Error).message); }
              }}>Libera tavolo</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
