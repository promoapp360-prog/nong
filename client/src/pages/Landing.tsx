import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { WEEKDAYS } from "@shared/settings";
import { api, type AppConfig, type MenuCategory } from "@/lib/api";
import { Brand, Footer, InstallButton, TestBanner } from "@/components/Layout";
import { ClockIcon, MODE_ICON, PhoneIcon, PinIcon } from "@/components/icons";
import { useI18n } from "@/lib/i18n";
import { useMode, type Mode } from "@/lib/mode";

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // da lunedì a domenica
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
  const about = (lang === "en" ? r?.aboutEn : r?.about)?.trim() || t("Nong Jia Le porta in tavola la cucina tradizionale cinese: piatti preparati al momento, dalle specialità in pentola ai classici della casa. Puoi ordinare online e ritirare al locale oppure riceverli comodamente a casa.");
  const accepting = !!s && s.acceptingOrders && (s.pickupEnabled || s.deliveryEnabled || s.dineInEnabled);
  const modes = (["PICKUP", "DELIVERY", "DINE_IN"] as Mode[]).filter(m => s ? (m === "PICKUP" ? s.pickupEnabled : m === "DELIVERY" ? s.deliveryEnabled : s.dineInEnabled) : m !== "DINE_IN");
  const popular = (menu ?? []).flatMap(c => c.products).filter(p => p.popular && p.available).slice(0, 6);
  const tel = r?.phone?.replace(/[^\d+]/g, "");
  const order = (m: Mode) => { st.setMode(m); go("/menu"); };

  return (
    <>
      <TestBanner mode={config?.paymentMode} />
      <Brand sticky />

      {/* Apertura */}
      <section className="relative overflow-hidden bg-brand text-white">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[.13]"
          style={{ backgroundImage: "radial-gradient(circle at 20% 20%, #D9A521 0, transparent 40%), radial-gradient(circle at 90% 80%, #D9A521 0, transparent 35%)" }} />
        <span aria-hidden lang="zh" className="pointer-events-none absolute -right-4 -top-10 select-none text-[16rem] font-bold leading-none text-white/[.06]">福</span>
        <div className="relative mx-auto grid max-w-5xl items-center gap-6 px-4 pb-24 pt-6 sm:pb-28 sm:pt-12 md:grid-cols-[1.25fr_1fr] md:gap-10">
          <img src="/images/hero.webp" alt="" aria-hidden width={1024} height={1024} fetchPriority="high"
            className="h-36 w-full rounded-2xl object-cover object-[50%_8%] shadow-2xl ring-2 ring-gold/60 md:order-last md:h-auto md:max-h-[460px] md:rounded-3xl md:object-center" />
          <div>
          <p className="text-xs font-semibold tracking-[.3em] text-gold sm:text-sm">{t("CUCINA TRADIZIONALE CINESE")}</p>
          <h1 className="font-display mt-3 max-w-2xl text-4xl font-bold leading-[1.1] sm:text-5xl lg:text-6xl">{t("Il sapore della cucina cinese tradizionale, a casa tua")}</h1>
          <p className="mt-4 max-w-xl text-base text-white/85 sm:text-lg">{t("Scegli dal menu, paga online con carta e ritira al locale oppure fatti portare tutto a domicilio.")}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => order(st.mode)} className="btn !bg-gold !text-ink !px-7 !font-bold">{accepting || !config ? t("Ordina ora") : t("Guarda il menu")}</button>
            {tel && <a href={`tel:${tel}`} className="btn border border-white/50 text-white hover:bg-white/10"><PhoneIcon className="h-5 w-5" />{r!.phone}</a>}
            <InstallButton className="text-sm underline text-white/90" />
          </div>
          {config && !accepting && <p role="status" className="mt-4 text-sm text-white/85">{t("In questo momento non accettiamo ordini online.")}</p>}
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-5xl px-4">
        {/* Come vuoi ordinare: le tre scelte, subito sotto l'apertura */}
        {accepting && modes.length > 0 && (
          <section className="relative z-10 -mt-16 grid gap-3 sm:-mt-20 sm:grid-cols-3" aria-label={t("Come vuoi ordinare?")}>
            {modes.map(m => { const Icon = MODE_ICON[m]; const [title, text] = MODE_TEXT[m]; return (
              <button key={m} type="button" onClick={() => order(m)}
                className="card group flex items-start gap-3 p-4 text-left shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand sm:flex-col sm:gap-2 sm:p-5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-light text-brand"><Icon className="h-7 w-7" /></span>
                <span>
                  <span className="font-display block text-xl font-bold">{t(title)}</span>
                  <span className="mt-0.5 block text-sm text-black/65">{t(text)}</span>
                  <span className="mt-2 inline-block text-sm font-semibold text-brand group-hover:underline">{t("Ordina")} →</span>
                </span>
              </button>); })}
          </section>
        )}

        {popular.length > 0 && (
          <section className="mt-14" aria-labelledby="fav">
            <div className="flex items-end justify-between gap-3">
              <h2 id="fav" className="font-display text-3xl font-bold">{t("Scelti per te")}</h2>
              <a href="/menu" className="text-sm font-semibold text-brand underline">{t("Vedi tutto il menu")}</a>
            </div>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {popular.map(p => (
                <li key={p.id} className="card flex items-center justify-between gap-3 p-4">
                  <span className="font-medium leading-snug">{name(p.name, p.nameEn)}</span>
                  <span className="shrink-0 rounded-full bg-gold/25 px-3 py-1 text-sm font-bold text-gold-dark">{money(p.priceCents)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {menu && menu.length > 0 && (
          <section className="mt-14" aria-labelledby="cats">
            <h2 id="cats" className="font-display text-3xl font-bold">{t("Il nostro menu")}</h2>
            <p className="mt-1 text-black/65">{t("{n} piatti in {c} categorie: scegli da dove cominciare.", { n: menu.reduce((n, c) => n + c.products.length, 0), c: menu.length })}</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {menu.map(c => <li key={c.id}><a href={`/menu?cat=${c.slug}`} className="inline-block rounded-full border border-black/10 bg-white px-4 py-2 text-sm font-medium hover:border-brand hover:text-brand">{name(c.name, c.nameEn)}</a></li>)}
            </ul>
          </section>
        )}

        <section id="chi-siamo" className="mt-14 scroll-mt-20" aria-labelledby="about">
          <div className="grid gap-6 md:grid-cols-5">
            <div className="md:col-span-3">
              <h2 id="about" className="font-display text-3xl font-bold">{t("Chi siamo")}</h2>
              <p className="mt-3 whitespace-pre-line text-lg leading-relaxed text-black/80">{about}</p>
            </div>
            <ul className="card space-y-3 p-5 md:col-span-2" aria-label={t("Perché ordinare da noi")}>
              {(["Piatti preparati al momento", "Pagamento sicuro con carta, senza contanti", "Ordini seguiti in tempo reale dal telefono"] as const).map(x => (
                <li key={x} className="flex items-start gap-2"><span aria-hidden className="mt-0.5 text-gold-dark">✔</span><span className="font-medium">{t(x)}</span></li>
              ))}
            </ul>
          </div>
        </section>

        <section id="orari" className="mt-14 scroll-mt-20" aria-labelledby="hours">
          <h2 id="hours" className="font-display text-3xl font-bold">{t("Orari e contatti")}</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="card p-5">
              <h3 className="flex items-center gap-2 font-bold"><ClockIcon className="h-5 w-5 text-brand" />{t("Orari di apertura")}</h3>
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
            <div className="card p-5 text-sm">
              <h3 className="flex items-center gap-2 font-bold"><PinIcon className="h-5 w-5 text-brand" />{t("Dove siamo")}</h3>
              {r?.address && <p className="mt-3 text-base">{r.address}</p>}
              {r?.phone && <p className="mt-1 text-base"><a className="underline" href={`tel:${tel}`}>{r.phone}</a></p>}
              {s?.deliveryEnabled && (
                <p className="mt-3 text-black/75">
                  {t("Consegna a domicilio: {fee} · minimo {min}", { fee: money(s.deliveryFeeCents), min: money(s.minDeliveryCents) })}
                  {r?.deliveryAreaNote ? ` · ${r.deliveryAreaNote}` : ""}
                </p>
              )}
              {r?.address && <a className="btn btn-ghost mt-4 w-full" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${r.name} ${r.address}`)}`}>{t("Apri in Mappe")}</a>}
              {!r?.address && !r?.phone && <p className="mt-3 text-black/60">{t("I recapiti saranno disponibili a breve.")}</p>}
            </div>
          </div>
        </section>

        <section className="mt-14 rounded-3xl bg-brand p-8 text-center text-white">
          <p className="font-display text-2xl font-bold sm:text-3xl">{t("Hai fame?")}</p>
          <button type="button" onClick={() => order(st.mode)} className="btn !bg-gold !text-ink mt-4 !px-8 !font-bold">{accepting || !config ? t("Ordina ora") : t("Guarda il menu")}</button>
        </section>
      </main>
      <Footer />
    </>
  );
}
