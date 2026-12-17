import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { api, type AppConfig, type Product, type Slot } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { useCart } from "@/lib/cart";
import { useMode, type Mode } from "@/lib/mode";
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
  const keyRef = useRef<{ hash: string; key: string }>({ hash: "", key: "" });
  const dialogRef = useRef<HTMLDivElement>(null);

  const subtotal = cart.lines.reduce((t, l) => t + (byId.get(l.productId)?.priceCents ?? 0) * l.quantity, 0);
  const fee = channel === "DELIVERY" ? s.deliveryFeeCents : 0;
  const min = channel === "DELIVERY" ? s.minDeliveryCents : channel === "PICKUP" ? s.minPickupCents : 0;
  const today = config.dates[0];

  useEffect(() => {
    setSlots(null); setSlot("");
    if (channel === "DINE_IN") return; // al tavolo non si sceglie l'orario
    api<Slot[]>(`/api/slots?channel=${channel}&date=${date}`).then(setSlots).catch(e => setError(errText(e)));
  }, [channel, date]); // eslint-disable-line react-hooks/exhaustive-deps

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
    dineIn && !(Number(st.table) >= 1 && Number(st.table) <= s.tableCount) ? t("Indica il numero del tavolo (da 1 a {max}).", { max: s.tableCount }) :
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
            {dineIn && (
              <div className="mt-3 flex items-center gap-3">
                <label className="text-sm font-semibold" htmlFor="co-table">{t("Numero del tavolo")}</label>
                <input id="co-table" className="input !w-24 text-center text-lg font-bold" inputMode="numeric" value={st.table} onChange={e => st.setTable(e.target.value)} required />
              </div>
            )}
          </fieldset>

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
            <div className="flex justify-between border-t border-black/10 pt-1 text-lg font-bold"><span>{t("Totale")}</span><span>{money(subtotal + fee)}</span></div>
            {dineIn && <p className="text-black/60">{t("L'ordine arriva in cucina subito dopo il pagamento.")}</p>}
            <p className="text-black/60">{t("Pagamento online con carta")}{config.paymentMode === "simulated" ? t(" (in prova: nessun addebito)") : ""}.</p>
          </div>

          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? t("Un attimo…") : t("Paga con carta · {total}", { total: money(subtotal + fee) })}</button>
          {problem && !busy && <p className="text-center text-sm text-black/60">{problem}</p>}
        </form>
      </div>
    </div>
  );
}
