import { useCallback, useEffect, useRef, useState } from "react";
import { formatEUR } from "@shared/money";
import { PAYMENT_LABEL, STATUS_LABEL } from "@shared/order";
import { WEEKDAYS, type Settings } from "@shared/settings";
import { ApiError, api, dateTimeIT, timeIT } from "@/lib/api";
import MenuManager from "./admin/MenuManager";
import Tables from "./admin/Tables";
import { centsToEuro, euroToCents } from "./admin/ui";
import { markPrinted, printTicket, printedIds } from "./admin/printing";

type AdminOrder = {
  id: string; number: number; channel: "PICKUP" | "DELIVERY" | "DINE_IN"; tableNumber: string | null; status: string; paymentStatus: string; paymentProvider: string;
  customerName: string; phone: string; email: string | null; address: string | null; city: string | null; notes: string | null;
  scheduledFor: string; totalCents: number; deliveryFeeCents: number;
  coverCount: number; coverCents: number; personNo: number | null; tableGuests: number | null; tableMode: string | null; items: { name: string; nameZh: string | null; unitCents: number; quantity: number }[];
};
const NEXT: Record<string, { to: string; label: string }> = {
  NEW: { to: "PREPARING", label: "Inizia preparazione" }, PREPARING: { to: "READY", label: "Segna pronto" }, READY: { to: "COMPLETED", label: "Consegnato / ritirato / servito" },
};

function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState(""); const [err, setErr] = useState("");
  return (
    <main className="safe-top mx-auto mt-16 max-w-sm px-4">
      <h1 className="text-2xl font-bold">Area riservata</h1><p className="text-black/60">Nong Jia Le · gestione ordini</p>
      <form className="card mt-6 space-y-3 p-4" onSubmit={async e => { e.preventDefault(); setErr(""); try { await api("/api/admin/login", { json: { password } }); onDone(); } catch (x) { setErr((x as Error).message); } }}>
        <div><label className="label" htmlFor="a-pw">Password</label><input id="a-pw" className="input" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required autoFocus /></div>
        {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
        <button className="btn btn-primary w-full">Accedi</button>
      </form>
    </main>
  );
}

function Orders() {
  const [scope, setScope] = useState<"open" | "done">("open");
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [msg, setMsg] = useState("");
  const [only, setOnly] = useState<"ALL" | "PICKUP" | "DELIVERY" | "DINE_IN">("ALL");
  // Ricezione ordini: si avvia con un tocco (il browser sblocca il suono solo dopo un tocco).
  const [active, setActive] = useState(false);
  const [autoPrint, setAutoPrint] = useState(() => { try { return localStorage.getItem("nong-autoprint") !== "0"; } catch { return true; } });
  const [alarm, setAlarm] = useState<AdminOrder[]>([]);
  const seen = useRef<Set<string> | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const wake = useRef<{ release: () => Promise<void> } | null>(null);

  const beep = useCallback(() => {
    try {
      const ctx = audio.current!;
      [0, 0.25, 0.5].forEach((t, i) => {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.connect(g); g.connect(ctx.destination); o.type = "square"; o.frequency.value = i === 1 ? 1175 : 880; g.gain.value = 0.25;
        o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.18);
      });
    } catch { /* audio non disponibile */ }
  }, []);

  // Suono ripetuto finché qualcuno non tocca «OK».
  useEffect(() => {
    if (!alarm.length || !active) return;
    beep(); const t = setInterval(beep, 2500); return () => clearInterval(t);
  }, [alarm.length, active, beep]);

  // Tiene lo schermo acceso mentre la ricezione è attiva (se il tablet lo permette).
  useEffect(() => {
    if (!active) return;
    const lock = async () => { try { wake.current = await (navigator as unknown as { wakeLock: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock.request("screen"); } catch { /* non supportato */ } };
    lock();
    const onVis = () => { if (document.visibilityState === "visible") lock(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { document.removeEventListener("visibilitychange", onVis); wake.current?.release().catch(() => {}); wake.current = null; };
  }, [active]);

  const load = useCallback(async () => {
    try {
      const list = await api<AdminOrder[]>(`/api/admin/orders?scope=${scope}`);
      setOrders(list);
      if (scope === "open") {
        const fresh = list.filter(o => o.status === "NEW");
        const ids = new Set(fresh.map(o => o.id));
        const isNew = seen.current ? fresh.filter(o => !seen.current!.has(o.id)) : [];
        seen.current = ids;
        if (active) {
          if (autoPrint) {
            const done = printedIds();
            const toPrint = fresh.filter(o => !done.has(o.id));
            markPrinted(toPrint.map(o => o.id));
            toPrint.forEach((o, i) => setTimeout(() => printTicket(o), i * 1500));
          }
          if (isNew.length) setAlarm(a => [...a, ...isNew.filter(n => !a.some(x => x.id === n.id))]);
        }
      }
    } catch (e) { setMsg((e as Error).message); }
  }, [scope, active, autoPrint]);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);

  function start() {
    audio.current ??= new AudioContext(); audio.current.resume().catch(() => {});
    // Gli ordini già presenti all'avvio non si ristampano (si possono stampare a mano).
    markPrinted(orders.filter(o => o.status === "NEW").map(o => o.id));
    setActive(true); beep();
  }
  function toggleAutoPrint() {
    const v = !autoPrint; setAutoPrint(v);
    try { localStorage.setItem("nong-autoprint", v ? "1" : "0"); } catch { /* */ }
  }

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
        {active && (
          <span className="ml-auto flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-800">● In ricezione 接单中</span>
            <button className="btn btn-ghost !py-2" aria-pressed={autoPrint} onClick={toggleAutoPrint}>{autoPrint ? "🖨 Stampa automatica: sì" : "🖨 Stampa automatica: no"}</button>
            <button className="btn btn-ghost !py-2" onClick={() => setActive(false)}>Ferma</button>
          </span>
        )}
      </div>
      {!active && scope === "open" && (
        <button onClick={start} className="mt-3 w-full rounded-2xl bg-green-600 p-5 text-center text-white shadow-lg hover:bg-green-700">
          <span className="block text-2xl font-bold">▶ 开始接单 · Avvia ricezione ordini</span>
          <span className="mt-1 block text-sm text-white/90">Tocca all'apertura: suono e stampa automatica dei nuovi ordini. Lascia questa pagina aperta.</span>
        </button>
      )}
      {alarm.length > 0 && active && (
        <div role="alertdialog" aria-modal="true" aria-label="Nuovo ordine" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-brand p-6 text-center text-white">
          <p className="text-5xl font-extrabold">新订单</p>
          <p className="text-3xl font-bold">NUOVO ORDINE</p>
          <p className="text-2xl">{alarm.map(o => `#${o.number} ${o.channel === "PICKUP" ? "自取 Asporto" : o.channel === "DELIVERY" ? "外送 Consegna" : `桌 ${o.tableNumber}`}`).join(" · ")}</p>
          {autoPrint && <p className="text-lg text-white/85">🖨 Stampato · 已打印</p>}
          <button autoFocus onClick={() => setAlarm([])} className="mt-4 rounded-2xl bg-white px-16 py-6 text-4xl font-extrabold text-brand shadow-xl">OK 好</button>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Filtra per tipo">
        {([["ALL", "Tutti"], ["PICKUP", "🥡 Asporto"], ["DELIVERY", "🛵 Consegna"], ["DINE_IN", "🍽 Tavolo"]] as const).map(([k, l]) => (
          <button key={k} aria-pressed={only === k} className={`rounded-full border px-3 py-1 text-sm ${only === k ? "border-brand bg-brand text-white" : "border-black/15 bg-white"}`} onClick={() => setOnly(k)}>{l}</button>))}
      </div>
      {msg && <p role="alert" className="mt-3 rounded-xl bg-gold/25 p-3 text-sm">{msg}</p>}
      {orders.length === 0 && <p className="mt-6 text-center text-black/60">Nessun ordine.</p>}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {orders.filter(o => only === "ALL" || o.channel === only).map(o => {
          const paidCancelled = o.status === "CANCELLED" && o.paymentStatus === "PAID";
          return (
            <article key={o.id} className={`card p-4 ${o.status === "NEW" ? "ring-2 ring-brand" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div><p className="text-xl font-bold">#{o.number} · {timeIT(o.scheduledFor)}</p><p className="text-sm font-semibold">{o.channel === "PICKUP" ? "🥡 Asporto" : o.channel === "DELIVERY" ? "🛵 Consegna" : `🍽 Tavolo ${o.tableNumber}${o.tableGuests ? ` · ${o.tableGuests} pers.` : ""}${o.tableMode === "SPLIT" && o.personNo ? ` · persona ${o.personNo}` : ""}`} · <span className="font-normal">{STATUS_LABEL[o.status]}</span></p></div>
                <p className="text-right font-bold">{formatEUR(o.totalCents)}<span className="block text-xs font-normal text-black/60">{o.paymentProvider === "COUNTER" && o.paymentStatus !== "PAID" ? "Da pagare alla cassa" : PAYMENT_LABEL[o.paymentStatus]}{o.paymentProvider === "SIMULATED" ? " (prova)" : ""}</span></p>
              </div>
              {paidCancelled && <p className="mt-2 rounded bg-red-50 p-2 text-sm text-red-800">Annullato ma pagato: da rimborsare.</p>}
              <ul className="mt-2 text-sm">{o.items.map((i, n) => <li key={n}><b>{i.quantity} ×</b> {i.name}</li>)}{o.coverCount > 0 && <li className="text-black/60">Coperto × {o.coverCount} · {formatEUR(o.coverCents)}</li>}</ul>
              {o.channel !== "DINE_IN" || o.phone ? <p className="mt-2 text-sm">{o.channel === "DINE_IN" && o.customerName.startsWith("Tavolo ") ? "" : `${o.customerName} · `}{o.phone && <a className="underline" href={`tel:${o.phone}`}>{o.phone}</a>}</p> : null}
              {o.address && <p className="text-sm">📍 {o.address}, {o.city}</p>}
              {o.notes && <p className="text-sm italic">“{o.notes}”</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {NEXT[o.status] && <button className="btn btn-primary !py-2" onClick={() => change(o, NEXT[o.status].to)}>{NEXT[o.status].label}</button>}
                <button className="btn btn-ghost !py-2" onClick={() => { printTicket(o); markPrinted([o.id]); }}>🖨 Stampa 打印</button>
                {o.paymentProvider === "COUNTER" && o.paymentStatus !== "PAID" && <button className="btn btn-ghost !py-2" onClick={async () => {
                  if (!confirm(`Segnare incassato l'ordine #${o.number} (${formatEUR(o.totalCents)})?`)) return;
                  try { await api(`/api/admin/orders/${o.id}/paid`, { json: {} }); load(); } catch (e) { setMsg((e as Error).message); }
                }}>💶 Incassato</button>}
                {NEXT[o.status] && <button className="btn btn-ghost !py-2 text-red-700" onClick={() => change(o, "CANCELLED")}>Annulla</button>}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function SettingsForm() {
  const [s, setS] = useState<Settings | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { api<Settings>("/api/admin/settings").then(setS).catch(e => setMsg(e.message)); }, []);
  if (!s) return <p>{msg || "Caricamento…"}</p>;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS({ ...s, [k]: v });
  const num = (k: "tableCount" | "slotMinutes" | "maxOrdersPerSlot" | "pickupLeadMinutes" | "deliveryLeadMinutes" | "daysAhead", label: string) => (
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
        {([["acceptingOrders", "Accetta ordini online (interruttore generale)"], ["pickupEnabled", "Asporto attivo"], ["deliveryEnabled", "Consegna attiva"], ["dineInEnabled", "Ordini al tavolo attivi (QR)"]] as const).map(([k, l]) => (
          <label key={k} className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={s[k]} onChange={e => set(k, e.target.checked)} />{l}</label>))}
      </div>
      <div className="card grid gap-3 p-4 sm:grid-cols-3">
        {eur("deliveryFeeCents", "Costo consegna")}{eur("minDeliveryCents", "Minimo consegna")}{eur("minPickupCents", "Minimo asporto")}
        {num("slotMinutes", "Ogni quanti minuti una fascia")}{num("maxOrdersPerSlot", "Ordini max per fascia")}{num("daysAhead", "Giorni in anticipo")}
        {num("pickupLeadMinutes", "Preavviso asporto (min)")}{num("deliveryLeadMinutes", "Preavviso consegna (min)")}
        <div><label className="label" htmlFor="set-pickfrom">Asporto ritirabile dalle (fino alla chiusura)</label><input id="set-pickfrom" type="time" className="input" value={s.pickupFrom} onChange={e => set("pickupFrom", e.target.value)} /></div>
      </div>
      <div className="card grid gap-3 p-4 sm:grid-cols-3">
        <h3 className="font-bold sm:col-span-3">Tavoli</h3>
        <div className="sm:col-span-2"><label className="label" htmlFor="set-tables">Numeri dei tavoli (separati da virgola)</label>
          <input id="set-tables" className="input" defaultValue={s.tableNumbers.join(", ")} onBlur={e => {
            const list = [...new Set(e.target.value.split(/[\s,;]+/).map(x => x.trim()).filter(x => /^\d{1,3}$/.test(x) && Number(x) > 0).map(x => String(Number(x))))];
            if (list.length) set("tableNumbers", list);
          }} /></div>
        <div><label className="label" htmlFor="set-cover">Coperto a persona (€)</label><input id="set-cover" className="input" inputMode="decimal" defaultValue={centsToEuro(s.coverCents)} onBlur={e => { const c = euroToCents(e.target.value); if (Number.isFinite(c)) set("coverCents", c); }} /></div>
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
  const [tab, setTab] = useState<"orders" | "menu" | "tables" | "settings">("orders");
  useEffect(() => { api("/api/admin/me").then(() => setMe(true)).catch(() => setMe(null)); }, []);
  useEffect(() => { document.title = "Gestione ordini · Nong Jia Le"; }, []);
  if (me === undefined) return <p className="p-6">Caricamento…</p>;
  if (me === null) return <Login onDone={() => setMe(true)} />;
  return (
    <div className="safe-top mx-auto max-w-5xl px-4 pb-16">
      <header className="flex flex-wrap items-center gap-2 py-4">
        <h1 className="mr-auto text-xl font-extrabold text-brand">Nong Jia Le · Gestione</h1>
        {([["orders", "Ordini"], ["menu", "Menu"], ["tables", "Tavoli e QR"], ["settings", "Impostazioni"]] as const).map(([k, l]) => (
          <button key={k} className={`btn !py-2 ${tab === k ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab(k)}>{l}</button>))}
        <button className="btn btn-ghost !py-2" onClick={async () => { await api("/api/admin/logout", { json: {} }); setMe(null); }}>Esci</button>
      </header>
      {tab === "orders" ? <Orders /> : tab === "menu" ? <MenuManager /> : tab === "tables" ? <Tables /> : <SettingsForm />}
    </div>
  );
}
