import { useCallback, useEffect, useRef, useState } from "react";
import { formatEUR } from "@shared/money";
import { PAYMENT_LABEL, STATUS_LABEL } from "@shared/order";
import { WEEKDAYS, type Settings } from "@shared/settings";
import { ApiError, api, dateTimeIT, timeIT, type Product } from "@/lib/api";

type AdminOrder = {
  id: string; number: number; channel: "PICKUP" | "DELIVERY"; status: string; paymentStatus: string; paymentProvider: string;
  customerName: string; phone: string; email: string | null; address: string | null; city: string | null; notes: string | null;
  scheduledFor: string; totalCents: number; deliveryFeeCents: number; items: { name: string; unitCents: number; quantity: number }[];
};
const NEXT: Record<string, { to: string; label: string }> = {
  NEW: { to: "PREPARING", label: "Inizia preparazione" }, PREPARING: { to: "READY", label: "Segna pronto" }, READY: { to: "COMPLETED", label: "Consegnato / ritirato" },
};
const euroToCents = (v: string) => Math.round(parseFloat(v.replace(",", ".")) * 100);
const centsToEuro = (c: number) => (c / 100).toFixed(2).replace(".", ",");

function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState(""); const [err, setErr] = useState("");
  return (
    <main className="mx-auto mt-16 max-w-sm px-4">
      <h1 className="text-2xl font-bold">Area riservata</h1><p className="text-black/60">Nong Jia Le · gestione ordini</p>
      <form className="card mt-6 space-y-3 p-4" onSubmit={async e => { e.preventDefault(); setErr(""); try { await api("/api/admin/login", { json: { password } }); onDone(); } catch (x) { setErr((x as Error).message); } }}>
        <div><label className="label" htmlFor="a-pw">Password</label><input id="a-pw" className="input" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required autoFocus /></div>
        {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
        <button className="btn btn-primary w-full">Accedi</button>
      </form>
    </main>
  );
}

function printOrder(o: AdminOrder) {
  const w = window.open("", "_blank", "width=380,height=600"); if (!w) { alert("Consenti i pop-up per stampare la comanda."); return; }
  const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
  w.document.write(`<html><head><title>Ordine ${o.number}</title><style>body{font:16px monospace;margin:8px}h1{font-size:22px;margin:0}hr{border:0;border-top:1px dashed #000}</style></head><body>
  <h1>#${o.number} ${o.channel === "PICKUP" ? "RITIRO" : "CONSEGNA"}</h1><div>${esc(dateTimeIT(o.scheduledFor))}</div><hr>
  ${o.items.map(i => `<div><b>${i.quantity} ×</b> ${esc(i.name)}</div>`).join("")}<hr>
  <div>${esc(o.customerName)} · ${esc(o.phone)}</div>${o.address ? `<div>${esc(o.address)}, ${esc(o.city ?? "")}</div>` : ""}
  ${o.notes ? `<div>NOTE: ${esc(o.notes)}</div>` : ""}<hr><div>Totale ${esc(formatEUR(o.totalCents))} · ${esc(PAYMENT_LABEL[o.paymentStatus] ?? "")}</div></body></html>`);
  w.document.close(); w.focus(); w.print();
}

function Orders() {
  const [scope, setScope] = useState<"open" | "done">("open");
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [msg, setMsg] = useState("");
  const [sound, setSound] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  const audio = useRef<AudioContext | null>(null);

  const beep = useCallback(() => {
    try {
      const ctx = audio.current!; const o = ctx.createOscillator(); const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination); o.frequency.value = 880; g.gain.value = 0.2; o.start(); o.stop(ctx.currentTime + 0.4);
    } catch { /* audio non disponibile */ }
  }, []);

  const load = useCallback(async () => {
    try {
      const list = await api<AdminOrder[]>(`/api/admin/orders?scope=${scope}`);
      setOrders(list);
      if (scope === "open") {
        const ids = new Set(list.filter(o => o.status === "NEW").map(o => o.id));
        if (seen.current && [...ids].some(i => !seen.current!.has(i)) && sound) beep();
        seen.current = ids;
      }
    } catch (e) { setMsg((e as Error).message); }
  }, [scope, sound, beep]);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);

  async function change(o: AdminOrder, status: string) {
    if (status === "CANCELLED" && !confirm(`Annullare l'ordine n. ${o.number}?${o.paymentStatus === "PAID" ? " Il cliente ha già pagato." : ""}`)) return;
    try {
      const r = await api<{ refundNeeded: boolean }>(`/api/admin/orders/${o.id}/status`, { json: { status } });
      setMsg(r.refundNeeded ? `Ordine ${o.number} annullato: ricorda di rimborsare il pagamento dalla dashboard Stripe.` : "");
    } catch (e) { setMsg((e as Error).message); }
    load();
  }

  return (
    <section>
      <div className="flex flex-wrap items-center gap-2">
        {(["open", "done"] as const).map(s => <button key={s} className={`btn !py-2 ${scope === s ? "btn-primary" : "btn-ghost"}`} onClick={() => setScope(s)}>{s === "open" ? "Da preparare" : "Ultimi 3 giorni"}</button>)}
        <button className="btn btn-ghost !py-2 ml-auto" aria-pressed={sound} onClick={() => { audio.current ??= new AudioContext(); setSound(v => !v); }}>{sound ? "🔔 Suono attivo" : "🔕 Attiva suono"}</button>
      </div>
      {msg && <p role="alert" className="mt-3 rounded-xl bg-gold/25 p-3 text-sm">{msg}</p>}
      {orders.length === 0 && <p className="mt-6 text-center text-black/60">Nessun ordine.</p>}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {orders.map(o => {
          const paidCancelled = o.status === "CANCELLED" && o.paymentStatus === "PAID";
          return (
            <article key={o.id} className={`card p-4 ${o.status === "NEW" ? "ring-2 ring-brand" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div><p className="text-xl font-bold">#{o.number} · {timeIT(o.scheduledFor)}</p><p className="text-sm">{o.channel === "PICKUP" ? "🥡 Ritiro" : "🛵 Consegna"} · {STATUS_LABEL[o.status]}</p></div>
                <p className="text-right font-bold">{formatEUR(o.totalCents)}<span className="block text-xs font-normal text-black/60">{PAYMENT_LABEL[o.paymentStatus]}{o.paymentProvider === "SIMULATED" ? " (prova)" : ""}</span></p>
              </div>
              {paidCancelled && <p className="mt-2 rounded bg-red-50 p-2 text-sm text-red-800">Annullato ma pagato: da rimborsare.</p>}
              <ul className="mt-2 text-sm">{o.items.map((i, n) => <li key={n}><b>{i.quantity} ×</b> {i.name}</li>)}</ul>
              <p className="mt-2 text-sm">{o.customerName} · <a className="underline" href={`tel:${o.phone}`}>{o.phone}</a></p>
              {o.address && <p className="text-sm">📍 {o.address}, {o.city}</p>}
              {o.notes && <p className="text-sm italic">“{o.notes}”</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {NEXT[o.status] && <button className="btn btn-primary !py-2" onClick={() => change(o, NEXT[o.status].to)}>{NEXT[o.status].label}</button>}
                <button className="btn btn-ghost !py-2" onClick={() => printOrder(o)}>Stampa</button>
                {NEXT[o.status] && <button className="btn btn-ghost !py-2 text-red-700" onClick={() => change(o, "CANCELLED")}>Annulla</button>}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Menu() {
  const [data, setData] = useState<{ categories: { id: number; name: string }[]; products: Product[] } | null>(null);
  const [msg, setMsg] = useState("");
  const load = () => api("/api/admin/products").then(setData).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);
  async function patch(id: number, body: object) {
    try { await api(`/api/admin/products/${id}`, { method: "PATCH", json: body }); setMsg(""); load(); } catch (e) { setMsg((e as Error).message); }
  }
  if (!data) return <p>Caricamento…</p>;
  return (
    <section>
      <p className="text-sm text-black/70">Disattiva un piatto quando è finito: sparisce dalla possibilità di ordinarlo. I prezzi si salvano quando esci dal campo.</p>
      {msg && <p role="alert" className="mt-2 rounded bg-red-50 p-2 text-sm text-red-800">{msg}</p>}
      {data.categories.map(c => (
        <div key={c.id} className="mt-5">
          <h3 className="font-bold">{c.name}</h3>
          <ul className="card mt-1 divide-y divide-black/10">
            {data.products.filter(p => p.categoryId === c.id).map(p => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 p-2">
                <span className={`min-w-0 flex-1 text-sm ${p.available ? "" : "line-through opacity-60"}`}>{p.name}</span>
                <input aria-label={`Prezzo ${p.name}`} className="input !w-24 !py-1 text-right" defaultValue={centsToEuro(p.priceCents)} inputMode="decimal"
                  onBlur={e => { const c2 = euroToCents(e.target.value); if (Number.isFinite(c2) && c2 >= 0 && c2 !== p.priceCents) patch(p.id, { priceCents: c2 }); else e.target.value = centsToEuro(p.priceCents); }} />
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={p.popular} onChange={e => patch(p.id, { popular: e.target.checked })} />In evidenza</label>
                <button className={`btn !px-3 !py-1 text-sm ${p.available ? "btn-ghost" : "btn-primary"}`} onClick={() => patch(p.id, { available: !p.available })}>{p.available ? "Segna esaurito" : "Riattiva"}</button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function SettingsForm() {
  const [s, setS] = useState<Settings | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { api<Settings>("/api/admin/settings").then(setS).catch(e => setMsg(e.message)); }, []);
  if (!s) return <p>{msg || "Caricamento…"}</p>;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS({ ...s, [k]: v });
  const num = (k: "slotMinutes" | "maxOrdersPerSlot" | "pickupLeadMinutes" | "deliveryLeadMinutes" | "daysAhead", label: string) => (
    <div><label className="label">{label}</label><input className="input" type="number" min={0} value={s[k]} onChange={e => set(k, Number(e.target.value))} /></div>);
  const eur = (k: "deliveryFeeCents" | "minDeliveryCents" | "minPickupCents", label: string) => (
    <div><label className="label">{label} (€)</label><input className="input" inputMode="decimal" defaultValue={centsToEuro(s[k])} onBlur={e => { const c = euroToCents(e.target.value); if (Number.isFinite(c)) set(k, c); }} /></div>);
  const setHours = (d: number, h: Settings["hours"][number]) => set("hours", s.hours.map((x, i) => i === d ? h : x));

  return (
    <form className="space-y-5" onSubmit={async e => {
      e.preventDefault();
      try { setS(await api<Settings>("/api/admin/settings", { method: "PUT", json: s })); setMsg("Impostazioni salvate."); } catch (x) { setMsg(x instanceof ApiError ? x.message : "Errore"); }
    }}>
      <div className="card space-y-2 p-4">
        <h3 className="font-bold">Servizio</h3>
        {([["acceptingOrders", "Accetta ordini online (interruttore generale)"], ["pickupEnabled", "Ritiro attivo"], ["deliveryEnabled", "Consegna attiva"]] as const).map(([k, l]) => (
          <label key={k} className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={s[k]} onChange={e => set(k, e.target.checked)} />{l}</label>))}
      </div>
      <div className="card grid gap-3 p-4 sm:grid-cols-3">
        {eur("deliveryFeeCents", "Costo consegna")}{eur("minDeliveryCents", "Minimo consegna")}{eur("minPickupCents", "Minimo ritiro")}
        {num("slotMinutes", "Ogni quanti minuti una fascia")}{num("maxOrdersPerSlot", "Ordini max per fascia")}{num("daysAhead", "Giorni in anticipo")}
        {num("pickupLeadMinutes", "Preavviso ritiro (min)")}{num("deliveryLeadMinutes", "Preavviso consegna (min)")}
      </div>
      <div className="card space-y-3 p-4">
        <h3 className="font-bold">Orari (vuoto = chiuso)</h3>
        {[1, 2, 3, 4, 5, 6, 0].map(d => (
          <div key={d} className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-sm font-medium">{WEEKDAYS[d]}</span>
            {s.hours[d].map((r, i) => (
              <span key={i} className="flex items-center gap-1">
                <input type="time" aria-label={`${WEEKDAYS[d]} dalle`} className="input !w-28 !py-1" value={r.from} onChange={e => setHours(d, s.hours[d].map((x, j) => j === i ? { ...x, from: e.target.value } : x))} />–
                <input type="time" aria-label={`${WEEKDAYS[d]} alle`} className="input !w-28 !py-1" value={r.to} onChange={e => setHours(d, s.hours[d].map((x, j) => j === i ? { ...x, to: e.target.value } : x))} />
                <button type="button" className="btn btn-ghost !px-2 !py-1" aria-label="Rimuovi fascia" onClick={() => setHours(d, s.hours[d].filter((_, j) => j !== i))}>✕</button>
              </span>
            ))}
            {s.hours[d].length < 3 && <button type="button" className="btn btn-ghost !px-2 !py-1 text-sm" onClick={() => setHours(d, [...s.hours[d], { from: "12:00", to: "14:00" }])}>+ fascia</button>}
          </div>
        ))}
      </div>
      <div className="card grid gap-3 p-4 sm:grid-cols-2">
        <h3 className="font-bold sm:col-span-2">Dati del locale (mostrati ai clienti e nell'informativa)</h3>
        {(["name", "phone", "address", "deliveryAreaNote"] as const).map(k => (
          <div key={k} className={k === "address" || k === "deliveryAreaNote" ? "sm:col-span-2" : ""}>
            <label className="label">{{ name: "Nome", phone: "Telefono", address: "Indirizzo", deliveryAreaNote: "Zona di consegna (es. «Solo Milano, entro 3 km»)" }[k]}</label>
            <input className="input" value={s.restaurant[k]} onChange={e => set("restaurant", { ...s.restaurant, [k]: e.target.value })} />
          </div>))}
        <div className="sm:col-span-2"><label className="label">Chi siamo (italiano) — se vuoto, il sito mostra un testo generico</label>
          <textarea className="input min-h-28" maxLength={1200} value={s.restaurant.about} onChange={e => set("restaurant", { ...s.restaurant, about: e.target.value })} /></div>
        <div className="sm:col-span-2"><label className="label">Chi siamo (inglese) — se vuoto, per l'inglese si usa il testo generico</label>
          <textarea className="input min-h-28" maxLength={1200} value={s.restaurant.aboutEn} onChange={e => set("restaurant", { ...s.restaurant, aboutEn: e.target.value })} /></div>
      </div>
      {msg && <p role="status" className="text-sm font-medium">{msg}</p>}
      <button className="btn btn-primary w-full sm:w-auto">Salva impostazioni</button>
    </form>
  );
}

export default function Admin() {
  const [me, setMe] = useState<boolean | null | undefined>(undefined);
  const [tab, setTab] = useState<"orders" | "menu" | "settings">("orders");
  useEffect(() => { api("/api/admin/me").then(() => setMe(true)).catch(() => setMe(null)); }, []);
  useEffect(() => { document.title = "Gestione ordini · Nong Jia Le"; }, []);
  if (me === undefined) return <p className="p-6">Caricamento…</p>;
  if (me === null) return <Login onDone={() => setMe(true)} />;
  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
      <header className="flex flex-wrap items-center gap-2 py-4">
        <h1 className="mr-auto text-xl font-extrabold text-brand">Nong Jia Le · Gestione</h1>
        {([["orders", "Ordini"], ["menu", "Menu"], ["settings", "Impostazioni"]] as const).map(([k, l]) => (
          <button key={k} className={`btn !py-2 ${tab === k ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab(k)}>{l}</button>))}
        <button className="btn btn-ghost !py-2" onClick={async () => { await api("/api/admin/logout", { json: {} }); setMe(null); }}>Esci</button>
      </header>
      {tab === "orders" ? <Orders /> : tab === "menu" ? <Menu /> : <SettingsForm />}
    </div>
  );
}
