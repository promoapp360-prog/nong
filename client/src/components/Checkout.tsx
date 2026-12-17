import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { api, type AppConfig, type Product, type Slot } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { useCart } from "@/lib/cart";
import { personKey, useMode, type Mode } from "@/lib/mode";
import TablePicker from "@/components/TablePicker";

type TableInfo = { table: string; coverCents: number; session: { guests: number; mode: "SHARED" | "SPLIT"; coverCount: number } | null };
import { MODE_ICON } from "@/components/icons";

const MODE_LABEL: Record<Mode, string> = { PICKUP: "Asporto", DELIVERY: "Consegna", DINE_IN: "Al tavolo" };
const FIELDS_KEY = "nong-customer-v1";
const loadSaved = () => { try { return JSON.parse(localStorage.getItem(FIELDS_KEY) || "{}"); } catch { return {}; } };

export default function Checkout({ config, byId, cart, onClose }: {
  config: AppConfig; byId: Map<number, Product>; cart: ReturnType<typeof useCart>; onClose: () => void;
}) {
  const { t, money, name: nm, error: errText, day } = useI18n();
  const s = config.settings;
  const saved = useMemo(loadSaved, []);
  const st = useMode();
  const enabled = ([["PICKUP", s.pickupEnabled], ["DELIVERY", s.deliveryEnabled], ["DINE_IN", s.dineInEnabled]] as const).filter(([, on]) => on).map(([m]) => m as Mode);
  const channel: Mode = enabled.includes(st.mode) ? st.mode : enabled[0];
  const dineIn = channel === "DINE_IN";
  const [date, setDate] = useState(config.dates[0]);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slot, setSlot] = useState("");
  const [name, setName] = useState<string>(saved.name ?? "");
  const [phone, setPhone] = useState<string>(saved.phone ?? "");
  const [email, setEmail] = useState<string>(saved.email ?? "");
  const [address, setAddress] = useState<string>(saved.address ?? "");
  const [city, setCity] = useState<string>(saved.city ?? "");
  const [notes, setNotes] = useState("");
  const [privacy, setPrivacy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tableInfo, setTableInfo] = useState<TableInfo | null>(null);
  const [guests, setGuests] = useState(2);
  const [splitMode, setSplitMode] = useState<"SHARED" | "SPLIT" | null>(null);
  const [payAt, setPayAt] = useState<"CARD" | "COUNTER">("CARD");
  const keyRef = useRef<{ hash: string; key: string }>({ hash: "", key: "" });
  const dialogRef = useRef<HTMLDivElement>(null);

  const subtotal = cart.lines.reduce((t, l) => t + (byId.get(l.productId)?.priceCents ?? 0) * l.quantity, 0);
  const fee = channel === "DELIVERY" ? s.deliveryFeeCents : 0;
  const tableOk = dineIn && s.tableNumbers.includes(st.table);
  const session = tableOk && tableInfo?.table === st.table ? tableInfo.session : null;
  // Coperti di questo ordine (il server ricalcola): capotavola = tutte le persone; ognuno per sé = il proprio.
  const covers = !dineIn ? 0 : session ? session.coverCount : splitMode === "SHARED" ? guests : splitMode === "SPLIT" ? 1 : 0;
  const cover = covers * s.coverCents;
  const total = subtotal + fee + cover;
  const min = channel === "DELIVERY" ? s.minDeliveryCents : channel === "PICKUP" ? s.minPickupCents : 0;
  const today = config.dates[0];

  useEffect(() => {
    setSlots(null); setSlot("");
    if (channel === "DINE_IN") return; // al tavolo non si sceglie l'orario
    api<Slot[]>(`/api/slots?channel=${channel}&date=${date}`).then(setSlots).catch(e => setError(errText(e)));
  }, [channel, date]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setTableInfo(null);
    if (!tableOk) return;
    api<TableInfo>(`/api/tables/${st.table}?person=${personKey()}`).then(setTableInfo).catch(() => setTableInfo(null));
  }, [tableOk, st.table]);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus(); };
  }, [onClose]);

  const problem =
    cart.count === 0 ? t("Il carrello è vuoto.") :
    subtotal < min ? t("Ordine minimo per la consegna: {min} (mancano {missing}).", { min: money(min), missing: money(min - subtotal) }) :
    dineIn && !tableOk ? t("Scegli il numero del tavolo.") :
    dineIn && !tableInfo ? t("Un attimo…") :
    dineIn && !session && !splitMode ? t("Scegli come ordinate al tavolo.") :
    !dineIn && !slot ? t("Scegli l'orario.") :
    !dineIn && name.trim().length < 2 ? t("Inserisci il nome.") :
    !dineIn && phone.trim().length < 6 ? t("Inserisci un numero di telefono.") :
    channel === "DELIVERY" && (address.trim().length < 5 || city.trim().length < 2) ? t("Inserisci indirizzo e città di consegna.") :
    !privacy ? t("Accetta l'informativa privacy per continuare.") : "";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (problem || busy) { setError(problem); return; }
    setBusy(true); setError("");
    const payload = {
      channel, customerName: name.trim(), phone: phone.trim(), email: email.trim() || undefined,
      tableNumber: dineIn ? String(Number(st.table)) : undefined,
      address: channel === "DELIVERY" ? address.trim() : undefined, city: channel === "DELIVERY" ? city.trim() : undefined,
      notes: notes.trim() || undefined, scheduledFor: dineIn ? undefined : slot, privacyAccepted: true,
      ...(dineIn ? { personKey: personKey(), payAt, ...(session ? {} : { guests, splitMode: splitMode ?? undefined }) } : {}),
      items: cart.lines.map(l => ({ productId: l.productId, quantity: l.quantity })),
    };
    // Stesso contenuto = stessa chiave (un doppio tocco non crea due ordini); contenuto diverso = nuova chiave.
    const hash = JSON.stringify(payload);
    if (keyRef.current.hash !== hash) keyRef.current = { hash, key: crypto.randomUUID() };
    try {
      try { localStorage.setItem(FIELDS_KEY, JSON.stringify({ name, phone, email, address, city })); } catch { /* ignora */ }
      const r = await api<{ redirectUrl: string }>("/api/orders", { json: { ...payload, idempotencyKey: keyRef.current.key } });
      window.location.assign(r.redirectUrl);
    } catch (err) {
      setError(err instanceof Error && "status" in err ? errText(err) : t("Connessione assente. Riprova."));
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="co-title"
        className="max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-paper p-4 pb-8 outline-none sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <h2 id="co-title" className="text-2xl font-bold">{t("Il tuo ordine")}</h2>
          <button className="btn btn-ghost !px-3 !py-1" onClick={onClose} aria-label={t("Chiudi")}>✕</button>
        </div>

        <ul className="mt-3 divide-y divide-black/10 card px-3">
          {cart.lines.map(l => { const p = byId.get(l.productId); if (!p) return null; return (
            <li key={l.productId} className="flex items-center justify-between gap-2 py-2">
              <span className="min-w-0 flex-1 text-sm">{l.quantity} × {nm(p.name, p.nameEn, p.nameZh)}</span>
              <span className="text-sm font-semibold">{money(p.priceCents * l.quantity)}</span>
              <button className="btn btn-ghost !px-2 !py-0.5 text-sm" onClick={() => cart.setQty(l.productId, l.quantity - 1)} aria-label={t("Togli {name}", { name: nm(p.name, p.nameEn, p.nameZh) })}>−</button>
              <button className="btn btn-ghost !px-2 !py-0.5 text-sm" onClick={() => cart.setQty(l.productId, l.quantity + 1)} aria-label={t("Aggiungi {name}", { name: nm(p.name, p.nameEn, p.nameZh) })}>+</button>
            </li>); })}
        </ul>

        <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
          <fieldset>
            <legend className="label">{t("Come vuoi ordinare?")}</legend>
            <div className={`grid gap-2 ${enabled.length === 3 ? "grid-cols-3" : enabled.length === 2 ? "grid-cols-2" : "grid-cols-1"}`}>
              {enabled.map(m => { const Icon = MODE_ICON[m]; return (
                <button type="button" key={m} aria-pressed={channel === m} onClick={() => st.setMode(m)}
                  className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-sm font-semibold ${channel === m ? "border-brand bg-brand text-white" : "border-black/15 bg-white"}`}>
                  <Icon className="h-5 w-5" />{t(MODE_LABEL[m])}
                </button>); })}
            </div>
            {channel === "DELIVERY" && <p className="mt-1 text-sm text-black/60">{t("Consegna {fee} · minimo {min}", { fee: money(s.deliveryFeeCents), min: money(s.minDeliveryCents) })}{s.restaurant.deliveryAreaNote ? ` · ${s.restaurant.deliveryAreaNote}` : ""}</p>}
            {channel === "PICKUP" && s.restaurant.address && <p className="mt-1 text-sm text-black/60">{t("Ritiro presso: {address}", { address: s.restaurant.address })}</p>}
            {dineIn && <div className="mt-3"><TablePicker id="co-table" tables={s.tableNumbers} value={st.table} onChange={st.setTable} /></div>}
          </fieldset>

          {dineIn && tableOk && tableInfo?.table === st.table && (session ? (
            <p role="status" className="rounded-xl bg-gold/20 p-3 text-sm">
              {session.mode === "SHARED"
                ? t("Il tavolo {n} è già aperto ({g} persone): questo ordine si aggiunge al conto del tavolo.", { n: st.table, g: session.guests })
                : t("Al tavolo {n} ognuno ordina per sé: paghi solo i tuoi piatti e il tuo coperto.", { n: st.table })}
            </p>
          ) : (
            <fieldset className="space-y-3">
              <legend className="label">{t("Siete al tavolo {n}: quanti siete?", { n: st.table })}</legend>
              <div className="flex items-center gap-3" role="group" aria-label={t("Numero di persone")}>
                <button type="button" className="btn btn-ghost h-12 w-12 !p-0 text-2xl" onClick={() => setGuests(g => Math.max(1, g - 1))} aria-label={t("Una persona in meno")}>−</button>
                <output className="w-12 text-center text-3xl font-bold" aria-live="polite">{guests}</output>
                <button type="button" className="btn btn-ghost h-12 w-12 !p-0 text-2xl" onClick={() => setGuests(g => Math.min(30, g + 1))} aria-label={t("Una persona in più")}>+</button>
                <span className="text-sm text-black/60">{t("persone")}</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t("Come ordinate?")}>
                {([["SHARED", "Ordino io per tutto il tavolo", "Una persona ordina e paga per tutti, coperti compresi."],
                   ["SPLIT", "Ognuno ordina per sé", "Ognuno scansiona il QR, ordina e paga i suoi piatti e il suo coperto."]] as const).map(([m, title, text]) => (
                  <button type="button" key={m} role="radio" aria-checked={splitMode === m} onClick={() => setSplitMode(m)}
                    className={`rounded-xl border p-3 text-left ${splitMode === m ? "border-brand bg-brand text-white" : "border-black/15 bg-white"}`}>
                    <span className="block font-bold">{t(title)}</span>
                    <span className={`mt-0.5 block text-sm ${splitMode === m ? "text-white/90" : "text-black/60"}`}>{t(text)}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          ))}

          {!dineIn && <fieldset>
            <legend className="label">{t("Quando?")}</legend>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {config.dates.map(d => (
                <button type="button" key={d} aria-pressed={date === d} onClick={() => setDate(d)}
                  className={`btn whitespace-nowrap !px-3 !py-2 text-sm ${date === d ? "btn-primary" : "btn-ghost"}`}>{day(d, today)}</button>
              ))}
            </div>
            {slots === null ? <p className="text-sm text-black/60">{t("Carico gli orari…")}</p>
              : slots.length === 0 ? <p className="text-sm text-black/60">{t("Nessun orario disponibile in questo giorno.")}</p>
              : (
                <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={t("Orario")}>
                  {slots.map(sl => (
                    <button type="button" key={sl.iso} role="radio" aria-checked={slot === sl.iso} disabled={!sl.available}
                      title={sl.reason === "full" ? t("Orario al completo") : sl.reason === "past" ? t("Troppo vicino") : undefined}
                      onClick={() => setSlot(sl.iso)}
                      className={`rounded-lg border px-1 py-2 text-sm font-medium ${slot === sl.iso ? "border-brand bg-brand text-white" : "border-black/15 bg-white"} ${sl.available ? "" : "opacity-40 line-through"}`}>
                      {sl.time}
                    </button>
                  ))}
                </div>
              )}
          </fieldset>}

          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="co-name">{t("Nome e cognome")}{dineIn ? ` ${t("(facoltativo)")}` : ""}</label><input id="co-name" className="input" autoComplete="name" value={name} onChange={e => setName(e.target.value)} required={!dineIn} /></div>
            <div><label className="label" htmlFor="co-phone">{t("Telefono")}{dineIn ? ` ${t("(facoltativo)")}` : ""}</label><input id="co-phone" className="input" type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} required={!dineIn} /></div>
          </div>
          <div><label className="label" htmlFor="co-email">{t("Email (facoltativa, per la ricevuta)")}</label><input id="co-email" className="input" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
          {channel === "DELIVERY" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2"><label className="label" htmlFor="co-addr">{t("Indirizzo (via, civico, scala/interno)")}</label><input id="co-addr" className="input" autoComplete="street-address" value={address} onChange={e => setAddress(e.target.value)} /></div>
              <div><label className="label" htmlFor="co-city">{t("Città")}</label><input id="co-city" className="input" autoComplete="address-level2" value={city} onChange={e => setCity(e.target.value)} /></div>
            </div>
          )}
          <div><label className="label" htmlFor="co-notes">{dineIn ? t("Note per la cucina (facoltative)") : t("Note per la cucina o il fattorino (facoltative)")}</label><textarea id="co-notes" className="input" rows={2} maxLength={300} value={notes} onChange={e => setNotes(e.target.value)} /></div>

          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 h-5 w-5" checked={privacy} onChange={e => setPrivacy(e.target.checked)} />
            <span>{t("Ho letto l'")}<Link href="/privacy" className="underline" target="_blank">{t("informativa privacy")}</Link>{t(" e acconsento al trattamento dei dati per questo ordine.")}</span>
          </label>

          <div className="card space-y-1 p-3 text-sm">
            <div className="flex justify-between"><span>{t("Prodotti")}</span><span>{money(subtotal)}</span></div>
            {fee > 0 && <div className="flex justify-between"><span>{t("Consegna")}</span><span>{money(fee)}</span></div>}
            {cover > 0 && <div className="flex justify-between"><span>{t("Coperto ({n} × {price})", { n: covers, price: money(s.coverCents) })}</span><span>{money(cover)}</span></div>}
            <div className="flex justify-between border-t border-black/10 pt-1 text-lg font-bold"><span>{t("Totale")}</span><span>{money(total)}</span></div>
          </div>

          {dineIn ? (
            <fieldset>
              <legend className="label">{t("Come paghi?")}</legend>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("Come paghi?")}>
                {([["CARD", "Con carta, ora"], ["COUNTER", "Alla cassa"]] as const).map(([m, label]) => (
                  <button type="button" key={m} role="radio" aria-checked={payAt === m} onClick={() => setPayAt(m)}
                    className={`rounded-xl border px-3 py-3 font-semibold ${payAt === m ? "border-brand bg-brand text-white" : "border-black/15 bg-white"}`}>{t(label)}</button>
                ))}
              </div>
              <p className="mt-1 text-sm text-black/60">{payAt === "COUNTER" ? t("L'ordine va subito in cucina; paghi alla cassa prima di uscire.") : t("L'ordine arriva in cucina subito dopo il pagamento.")}</p>
            </fieldset>
          ) : (
            <p className="text-sm text-black/60">{t("Pagamento online con carta")}{config.paymentMode === "simulated" ? t(" (in prova: nessun addebito)") : ""}.</p>
          )}

          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? t("Un attimo…") : dineIn && payAt === "COUNTER" ? t("Invia l'ordine · {total} alla cassa", { total: money(total) }) : t("Paga con carta · {total}", { total: money(total) })}</button>
          {problem && !busy && <p className="text-center text-sm text-black/60">{problem}</p>}
        </form>
      </div>
    </div>
  );
}
