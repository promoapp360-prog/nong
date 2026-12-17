import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { WEEKDAYS } from "@shared/settings";
import { api, type AppConfig, type MenuCategory } from "@/lib/api";
import { Brand, Footer, TestBanner } from "@/components/Layout";
import { ClockIcon, MODE_ICON, PhoneIcon, PinIcon } from "@/components/icons";
import { useI18n } from "@/lib/i18n";
import { useMode, type Mode } from "@/lib/mode";

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // da lunedì a domenica
const STEPS: [string, string][] = [
  ["Scegli i piatti", "Sfoglia il menu a categorie e aggiungi al carrello."],
  ["Paga online", "Con carta, in modo sicuro. Nessun contante."],
  ["Ritira o ricevi", "Al locale, a casa tua o direttamente al tavolo."],
];
const MODE_TEXT: Record<Mode, [string, string]> = {
  PICKUP: ["Asporto", "Ordina, paga online e ritira al locale senza fare coda."],
  DELIVERY: ["Consegna", "Te lo portiamo a casa, caldo, all'orario che scegli."],
  DINE_IN: ["Al tavolo", "Ordina dal telefono con il QR del tavolo: arriva subito in cucina."],
};

export default function Landing() {
  const { t, lang, money, name } = useI18n();
  const [, go] = useLocation();
  const st = useMode();
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [menu, setMenu] = useState<MenuCategory[] | null>(null);
  useEffect(() => {
    api<AppConfig>("/api/config").then(setConfig).catch(() => {});
    api<MenuCategory[]>("/api/menu").then(setMenu).catch(() => {});
  }, []);
  // Se si arriva da un link tipo /#chi-siamo, dopo il caricamento si scorre fino alla sezione.
  useEffect(() => {
    if (!config || !window.location.hash) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [config]);

  const s = config?.settings;
  const r = s?.restaurant;
  const about = (lang === "en" ? r?.aboutEn : r?.about)?.trim() || t("Nong Jia Le (农家乐) è il nome dei ristoranti di campagna cinesi, dove si mangia in famiglia piatti semplici e genuini. Dal maggio 2026 portiamo questa cucina tradizionale a Castronno, in provincia di Varese: ordina online e ritira al locale, fatti portare tutto a casa o mangia comodamente al tavolo.");
  const accepting = !!s && s.acceptingOrders && (s.pickupEnabled || s.deliveryEnabled || s.dineInEnabled);
  const modes = (["PICKUP", "DELIVERY", "DINE_IN"] as Mode[]).filter(m => s ? (m === "PICKUP" ? s.pickupEnabled : m === "DELIVERY" ? s.deliveryEnabled : s.dineInEnabled) : m !== "DINE_IN");
  const popular = (menu ?? []).flatMap(c => c.products).filter(p => p.popular && p.available).sort((a, b) => Number(!!b.imageUrl) - Number(!!a.imageUrl)).slice(0, 6); // prima quelli con la foto
  const dishes = (menu ?? []).reduce((n, c) => n + c.products.length, 0);
  const tel = r?.phone?.replace(/[^\d+]/g, "");
  const order = (m: Mode) => { st.setMode(m); go("/menu"); };

  return (
    <>
      <TestBanner mode={config?.paymentMode} />
      <Brand sticky />

      {/* Apertura: immagine intera accanto al testo, due sole scelte chiare */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand to-brand-dark text-white">
        <div className="mx-auto grid max-w-5xl items-center gap-6 px-4 py-6 md:grid-cols-2 md:gap-10 md:py-14">
          <img src="/images/hero.webp" alt="" aria-hidden width={1024} height={1024} fetchPriority="high"
            className="aspect-[5/4] w-full rounded-3xl object-cover object-[50%_42%] shadow-2xl ring-2 ring-gold/60 md:order-last md:aspect-square" />
          <div className="pb-4 md:pb-0">
            <p className="text-xs font-semibold tracking-[.3em] text-gold sm:text-sm">{t("CUCINA TRADIZIONALE CINESE")}</p>
            <h1 className="font-display mt-3 text-4xl font-bold leading-[1.1] sm:text-5xl">{t("Cucina cinese tradizionale, come in famiglia")}</h1>
            <p className="mt-4 max-w-md text-base text-white/90 sm:text-lg">{t("Ordina da asporto, fatti portare tutto a casa o ordina dal tavolo. Paghi online con carta, in modo sicuro.")}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a href="#ordina" className="btn !bg-gold !text-ink !px-7 !font-bold">{accepting || !config ? t("Ordina ora") : t("Guarda il menu")}</a>
              <a href="#orari" className="btn border border-white/60 text-white hover:bg-white/10"><PinIcon className="h-5 w-5" />{t("Dove siamo")}</a>
            </div>
            {config && !accepting && <p role="status" className="mt-4 text-sm text-white/90">{t("In questo momento non accettiamo ordini online.")}</p>}
          </div>
        </div>
      </section>

      <main>
        {/* Come vuoi ordinare */}
        <section id="ordina" className="mx-auto max-w-5xl scroll-mt-16 px-4 pt-12" aria-labelledby="how">
          <h2 id="how" className="font-display text-3xl font-bold">{t("Come vuoi ordinare?")}</h2>
          {accepting && modes.length > 0 ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {modes.map(m => { const Icon = MODE_ICON[m]; const [title, text] = MODE_TEXT[m]; return (
                <button key={m} type="button" onClick={() => order(m)}
                  className="card group flex items-start gap-4 p-5 text-left shadow-md transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand sm:flex-col sm:gap-3">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-light text-brand"><Icon className="h-8 w-8" /></span>
                  <span>
                    <span className="font-display block text-2xl font-bold">{t(title)}</span>
                    <span className="mt-1 block text-sm text-black/65">{t(text)}</span>
                    <span className="mt-3 inline-block font-semibold text-brand group-hover:underline">{t("Ordina")} →</span>
                  </span>
                </button>); })}
            </div>
          ) : config && <p role="status" className="mt-3 text-black/70">{t("In questo momento non accettiamo ordini online.")}</p>}
          <p className="mt-4 text-sm text-black/65">{t("Vuoi solo dare un'occhiata?")} <a href="/menu" className="font-semibold text-brand underline">{t("Guarda il menu")}</a></p>
        </section>

        {/* Come funziona */}
        <section className="mx-auto max-w-5xl px-4 pt-14" aria-labelledby="steps">
          <h2 id="steps" className="font-display text-3xl font-bold">{t("Come funziona")}</h2>
          <ol className="mt-5 grid gap-3 sm:grid-cols-3">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="flex items-start gap-3 rounded-2xl border border-black/10 bg-white p-4">
                <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand font-bold text-white">{i + 1}</span>
                <span><span className="block font-bold">{t(title)}</span><span className="mt-0.5 block text-sm text-black/65">{t(text)}</span></span>
              </li>
            ))}
          </ol>
        </section>

        {/* Chi siamo */}
        <section id="chi-siamo" className="mx-auto mt-14 max-w-5xl scroll-mt-16 px-4" aria-labelledby="about">
          <div className="grid items-center gap-6 md:grid-cols-2 md:gap-10">
            <img src="/images/tavola.webp" alt="" aria-hidden width={800} height={800} loading="lazy" className="aspect-[4/3] w-full rounded-3xl object-cover shadow-lg ring-2 ring-gold/50 md:aspect-square" />
            <div>
              <h2 id="about" className="font-display text-3xl font-bold">{t("Chi siamo")}</h2>
              <p className="mt-3 whitespace-pre-line text-lg leading-relaxed text-black/80">{about}</p>
              <ul className="mt-5 space-y-2" aria-label={t("Perché ordinare da noi")}>
                {(["Piatti preparati al momento", "Pagamento sicuro con carta, senza contanti", "Ordini seguiti in tempo reale dal telefono"] as const).map(x => (
                  <li key={x} className="flex items-start gap-2"><span aria-hidden className="mt-0.5 text-gold-dark">✔</span><span className="font-medium">{t(x)}</span></li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Specialità: solo un assaggio, il menu completo è una pagina a parte */}
        {popular.length > 0 && (
          <section className="mx-auto mt-14 max-w-5xl px-4" aria-labelledby="fav">
            <h2 id="fav" className="font-display text-3xl font-bold">{t("Le nostre specialità")}</h2>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {popular.map(p => (
                <li key={p.id} className="card overflow-hidden">
                  {p.imageUrl && <img src={p.imageUrl} alt={name(p.name, p.nameEn, p.nameZh)} loading="lazy" decoding="async" width={600} height={450} className="aspect-[4/3] w-full object-cover" />}
                  <div className="flex items-center justify-between gap-3 p-4">
                    <span className="font-medium leading-snug">{name(p.name, p.nameEn, p.nameZh)}</span>
                    <span className="shrink-0 rounded-full bg-gold/25 px-3 py-1 text-sm font-bold text-gold-dark">{money(p.priceCents)}</span>
                  </div>
                </li>
              ))}
            </ul>
            <a href="/menu" className="btn btn-ghost mt-5 inline-flex">{t("Vedi tutto il menu")} {dishes > 0 && `(${dishes})`}</a>
          </section>
        )}

        {/* Dove siamo e orari */}
        <section id="orari" className="mx-auto mt-14 max-w-5xl scroll-mt-16 px-4" aria-labelledby="hours">
          <h2 id="hours" className="font-display text-3xl font-bold">{t("Dove siamo e orari")}</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="card p-5 text-sm">
              <h3 className="flex items-center gap-2 text-base font-bold"><PinIcon className="h-5 w-5 text-brand" />{t("Dove siamo")}</h3>
              {r?.address && <p className="mt-3 text-lg">{r.address}</p>}
              {r?.phone && <p className="mt-1 text-lg"><a className="underline" href={`tel:${tel}`}>{r.phone}</a></p>}
              {s?.deliveryEnabled && (
                <p className="mt-3 text-black/75">
                  {t("Consegna a domicilio: {fee} · minimo {min}", { fee: money(s.deliveryFeeCents), min: money(s.minDeliveryCents) })}
                  {r?.deliveryAreaNote ? ` · ${r.deliveryAreaNote}` : ""}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {r?.address && <a className="btn btn-ghost flex-1" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${r.name} ${r.address}`)}`}>{t("Apri in Mappe")}</a>}
                {tel && <a className="btn flex-1" href={`tel:${tel}`}><PhoneIcon className="h-5 w-5" />{t("Chiamaci")}</a>}
              </div>
              {!r?.address && !r?.phone && <p className="mt-3 text-black/60">{t("I recapiti saranno disponibili a breve.")}</p>}
            </div>
            <div className="card p-5">
              <h3 className="flex items-center gap-2 text-base font-bold"><ClockIcon className="h-5 w-5 text-brand" />{t("Orari di apertura")}</h3>
              {s ? (
                <dl className="mt-3 space-y-1.5 text-sm">
                  {ORDER.map(d => (
                    <div key={d} className="flex justify-between gap-3 border-b border-black/5 pb-1.5 last:border-0">
                      <dt className="font-medium">{t(WEEKDAYS[d])}</dt>
                      <dd className="text-right text-black/75">{s.hours[d].length ? s.hours[d].map(h => `${h.from}–${h.to}`).join(" · ") : t("Chiuso")}</dd>
                    </div>
                  ))}
                </dl>
              ) : <p className="mt-2 text-sm text-black/60">…</p>}
            </div>
          </div>
        </section>

        <section className="mx-auto mt-14 max-w-5xl px-4">
          <div className="rounded-3xl bg-brand p-8 text-center text-white">
            <p className="font-display text-2xl font-bold sm:text-3xl">{t("Hai fame?")}</p>
            <a href="#ordina" className="btn !bg-gold !text-ink mt-4 !px-8 !font-bold">{accepting || !config ? t("Ordina ora") : t("Guarda il menu")}</a>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
