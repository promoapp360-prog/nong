import { useEffect, useState } from "react";
import { Link } from "wouter";
import { WEEKDAYS } from "@shared/settings";
import { api, type AppConfig, type MenuCategory } from "@/lib/api";
import { Brand, Footer, InstallButton, Page, TestBanner } from "@/components/Layout";
import { useI18n } from "@/lib/i18n";

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // da lunedì a domenica

export default function Landing() {
  const { t, lang, money, name } = useI18n();
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [menu, setMenu] = useState<MenuCategory[] | null>(null);
  useEffect(() => {
    api<AppConfig>("/api/config").then(setConfig).catch(() => {});
    api<MenuCategory[]>("/api/menu").then(setMenu).catch(() => {});
  }, []);
  // Se si arriva da un link tipo /#chi-siamo, dopo il caricamento si scorre fino alla sezione.
  useEffect(() => {
    if (!config || !location.hash) return;
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [config]);

  const r = config?.settings.restaurant;
  const about = (lang === "en" ? r?.aboutEn : r?.about)?.trim() || t("Nong Jia Le porta in tavola la cucina tradizionale cinese: piatti preparati al momento, dalle specialità in pentola ai classici della casa. Puoi ordinare online e ritirare al locale oppure riceverli comodamente a casa.");
  const accepting = config?.settings.acceptingOrders && (config.settings.pickupEnabled || config.settings.deliveryEnabled);
  const popular = (menu ?? []).flatMap(c => c.products).filter(p => p.popular && p.available).slice(0, 6);
  const tel = r?.phone?.replace(/[^\d+]/g, "");

  return (
    <>
      <TestBanner mode={config?.paymentMode} />
      <Brand />
      <nav className="sticky top-0 z-20 border-b border-black/10 bg-paper/95 backdrop-blur" aria-label={t("Menu del sito")}>
        <div className="mx-auto flex max-w-3xl justify-center gap-5 px-4 py-2 text-sm font-semibold">
          <a href="#chi-siamo">{t("Chi siamo")}</a>
          <Link href="/menu">{t("Menu")}</Link>
          <a href="#orari">{t("Orari e contatti")}</a>
        </div>
      </nav>

      <section className="bg-brand text-white">
        <div className="mx-auto max-w-3xl px-4 pb-10 pt-6 text-center">
          <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">{t("Il sapore della cucina cinese tradizionale, a casa tua")}</h1>
          <p className="mx-auto mt-3 max-w-xl text-white/85">{t("Scegli dal menu, paga online con carta e ritira al locale oppure fatti portare tutto a domicilio.")}</p>
          <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
            <Link href="/menu" className="btn !bg-gold !text-ink w-full sm:w-auto sm:min-w-52 !font-bold">{accepting === false ? t("Guarda il menu") : t("Ordina ora")}</Link>
            {tel && <a href={`tel:${tel}`} className="btn w-full border border-white/50 text-white sm:w-auto">{t("Chiama {phone}", { phone: r!.phone })}</a>}
          </div>
          {config && accepting === false && <p role="status" className="mt-4 text-sm text-white/85">{t("In questo momento non accettiamo ordini online.")}</p>}
          <div className="mt-4 flex justify-center"><InstallButton className="text-sm underline text-white/90" /></div>
        </div>
      </section>

      <Page>
        <section className="mt-10" aria-labelledby="how">
          <h2 id="how" className="text-2xl font-bold">{t("Come funziona")}</h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-3">
            {([
              ["1", "Scegli i piatti", "Sfoglia il menu e aggiungi quello che vuoi al carrello."],
              ["2", "Paga con carta", "Scegli ritiro o consegna, l'orario e paga online in sicurezza."],
              ["3", "Ritira o ricevi", "Segui l'ordine in tempo reale e vieni a ritirarlo o aspetta il fattorino."],
            ] as const).map(([n, h, b]) => (
              <li key={n} className="card p-4">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand font-bold text-white" aria-hidden>{n}</span>
                <p className="mt-2 font-bold">{t(h)}</p>
                <p className="mt-1 text-sm text-black/70">{t(b)}</p>
              </li>
            ))}
          </ol>
        </section>

        {popular.length > 0 && (
          <section className="mt-10" aria-labelledby="fav">
            <h2 id="fav" className="text-2xl font-bold">{t("Scelti per te")}</h2>
            <ul className="mt-2 divide-y divide-black/10">
              {popular.map(p => (
                <li key={p.id} className="flex items-baseline justify-between gap-3 py-3">
                  <span className="font-medium">{name(p.name, p.nameEn)}</span>
                  <span className="font-semibold text-brand">{money(p.priceCents)}</span>
                </li>
              ))}
            </ul>
            <Link href="/menu" className="btn btn-primary mt-3 w-full sm:w-auto">{t("Vedi tutto il menu")}</Link>
          </section>
        )}

        <section id="chi-siamo" className="scroll-mt-16 mt-10" aria-labelledby="about">
          <h2 id="about" className="text-2xl font-bold">{t("Chi siamo")}</h2>
          <p className="mt-3 whitespace-pre-line leading-relaxed text-black/80">{about}</p>
        </section>

        <section id="orari" className="scroll-mt-16 mt-10" aria-labelledby="hours">
          <h2 id="hours" className="text-2xl font-bold">{t("Orari e contatti")}</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div className="card p-4">
              <h3 className="font-bold">{t("Orari di apertura")}</h3>
              {config ? (
                <dl className="mt-2 space-y-1 text-sm">
                  {ORDER.map(d => (
                    <div key={d} className="flex justify-between gap-3">
                      <dt className="font-medium">{t(WEEKDAYS[d])}</dt>
                      <dd className="text-right text-black/75">{config.settings.hours[d].length ? config.settings.hours[d].map(h => `${h.from}–${h.to}`).join(" · ") : t("Chiuso")}</dd>
                    </div>
                  ))}
                </dl>
              ) : <p className="mt-2 text-sm text-black/60">…</p>}
            </div>
            <div className="card p-4 text-sm">
              <h3 className="font-bold">{t("Dove siamo")}</h3>
              {r?.address && <p className="mt-2">{r.address}</p>}
              {r?.phone && <p className="mt-1"><a className="underline" href={`tel:${tel}`}>{r.phone}</a></p>}
              {config?.settings.deliveryEnabled && (
                <p className="mt-3 text-black/75">
                  {t("Consegna a domicilio: {fee} · minimo {min}", { fee: money(config.settings.deliveryFeeCents), min: money(config.settings.minDeliveryCents) })}
                  {r?.deliveryAreaNote ? ` · ${r.deliveryAreaNote}` : ""}
                </p>
              )}
              {r?.address && <a className="btn btn-ghost mt-3 w-full" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${r.name} ${r.address}`)}`}>{t("Apri in Mappe")}</a>}
              {!r?.address && !r?.phone && <p className="mt-2 text-black/60">{t("I recapiti saranno disponibili a breve.")}</p>}
            </div>
          </div>
        </section>

        <section className="mt-10 rounded-2xl bg-brand p-6 text-center text-white">
          <p className="text-xl font-bold">{t("Hai fame?")}</p>
          <Link href="/menu" className="btn !bg-gold !text-ink mt-3 w-full sm:w-auto sm:min-w-52 !font-bold">{accepting === false ? t("Guarda il menu") : t("Ordina ora")}</Link>
        </section>
      </Page>
      <Footer />
    </>
  );
}
