import { useEffect, useMemo, useRef, useState } from "react";
import { api, type AppConfig, type MenuCategory, type Product } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { Brand, Footer, Page, TestBanner } from "@/components/Layout";
import Checkout from "@/components/Checkout";
import { useI18n } from "@/lib/i18n";
import { applyTableFromUrl, useMode, type Mode } from "@/lib/mode";
import { MODE_ICON, MenuIcon } from "@/components/icons";

function Stepper({ qty, onChange, disabled, label }: { qty: number; onChange: (n: number) => void; disabled?: boolean; label: string }) {
  const { t } = useI18n();
  if (qty === 0)
    return <button className="btn btn-primary !px-4 !py-2" disabled={disabled} onClick={() => onChange(1)} aria-label={t("Aggiungi {name}", { name: label })}>{disabled ? t("Esaurito") : t("Aggiungi")}</button>;
  return (
    <div className="flex items-center gap-1" role="group" aria-label={t("Quantità di {name}", { name: label })}>
      <button className="btn btn-ghost !px-3 !py-2" onClick={() => onChange(qty - 1)} aria-label={t("Togli una porzione di {name}", { name: label })}>−</button>
      <span className="w-8 text-center font-semibold" aria-live="polite">{qty}</span>
      <button className="btn btn-ghost !px-3 !py-2" onClick={() => onChange(qty + 1)} disabled={qty >= 20} aria-label={t("Aggiungi una porzione di {name}", { name: label })}>+</button>
    </div>
  );
}

function PhotoViewer({ src, title, onClose }: { src: string; title: string; onClose: () => void }) {
  const { t } = useI18n();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/80 p-4" onClick={onClose}>
      <img src={src} alt={title} className="max-h-[78vh] max-w-full rounded-2xl object-contain shadow-2xl" />
      <p className="text-center font-medium text-white">{title}</p>
      <button type="button" autoFocus className="btn !bg-white !text-ink" onClick={onClose}>{t("Chiudi")}</button>
    </div>
  );
}

function ProductRow({ p, qty, setQty }: { p: Product; qty: number; setQty: (id: number, n: number) => void }) {
  const { t, money, name } = useI18n();
  const title = name(p.name, p.nameEn, p.nameZh);
  const desc = name(p.description ?? "", p.descriptionEn);
  const [zoom, setZoom] = useState(false);
  return (
    <li className={`flex items-start gap-3 py-3 ${p.available ? "" : "opacity-50"}`}>
      {p.imageUrl && (
        <button type="button" onClick={() => setZoom(true)} aria-label={`${t("Ingrandisci la foto")}: ${title}`} className="shrink-0 overflow-hidden rounded-xl ring-1 ring-black/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
          <img src={p.imageUrl} alt={title} loading="lazy" decoding="async" width={96} height={96} className="h-20 w-20 object-cover sm:h-24 sm:w-24" />
        </button>
      )}
      {zoom && p.imageUrl && <PhotoViewer src={p.imageUrl} title={title} onClose={() => setZoom(false)} />}
      <div className="min-w-0 flex-1">
        <p className="font-medium leading-snug">{title}</p>
        {desc && <p className="text-sm text-black/60">{desc}</p>}
        {p.allergens.length > 0 && <p className="text-xs text-black/50">{t("Allergeni: {list}", { list: p.allergens.join(", ") })}</p>}
        <p className="mt-0.5 font-semibold text-brand">{money(p.priceCents)}</p>
        {p.popular && <span className="mt-1 inline-block rounded bg-gold/25 px-2 py-0.5 text-xs font-semibold text-gold-dark">{t("Scelto per te")}</span>}
      </div>
      <Stepper qty={qty} onChange={n => setQty(p.id, n)} disabled={!p.available} label={title} />
    </li>
  );
}

const MODE_LABEL: Record<Mode, string> = { PICKUP: "Asporto", DELIVERY: "Consegna", DINE_IN: "Al tavolo" };

export function ModeBar({ config, compact }: { config: AppConfig; compact?: boolean }) {
  const { t, money } = useI18n();
  const st = useMode();
  const s = config.settings;
  const enabled = ([["PICKUP", s.pickupEnabled], ["DELIVERY", s.deliveryEnabled], ["DINE_IN", s.dineInEnabled]] as const).filter(([, on]) => on).map(([m]) => m as Mode);
  const mode = enabled.includes(st.mode) ? st.mode : enabled[0];
  if (!mode) return null;
  return (
    <section className="card p-3" aria-label={t("Come vuoi ordinare?")}>
      {!compact && <p className="mb-2 text-sm font-semibold text-black/70">{t("Come vuoi ordinare?")}</p>}
      <div className={`grid gap-2 ${enabled.length === 3 ? "grid-cols-3" : enabled.length === 2 ? "grid-cols-2" : "grid-cols-1"}`} role="group">
        {enabled.map(m => {
          const Icon = MODE_ICON[m];
          return (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => st.setMode(m)}
              className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-sm font-semibold transition ${mode === m ? "border-brand bg-brand text-white" : "border-black/15 bg-white text-ink hover:bg-black/5"}`}>
              <Icon className="h-6 w-6" />{t(MODE_LABEL[m])}
            </button>
          );
        })}
      </div>
      {mode === "DINE_IN" && (
        <div className="mt-3 flex items-center gap-3">
          <label htmlFor="mb-table" className="text-sm font-semibold">{t("Numero del tavolo")}</label>
          <input id="mb-table" className="input !w-24 text-center text-lg font-bold" inputMode="numeric" autoComplete="off" placeholder="—"
            value={st.table} onChange={e => st.setTable(e.target.value)} aria-describedby="mb-table-hint" />
          <p id="mb-table-hint" className="text-xs text-black/60">{t("Lo trovi sul segnatavolo o nel QR.")}</p>
        </div>
      )}
      {mode === "PICKUP" && <p className="mt-2 text-sm text-black/65">{t("Pronto in circa {min} minuti, lo ritiri al locale.", { min: s.pickupLeadMinutes })}{s.restaurant.address ? ` ${s.restaurant.address}` : ""}</p>}
      {mode === "DELIVERY" && <p className="mt-2 text-sm text-black/65">{t("Consegna {fee} · minimo {min}", { fee: money(s.deliveryFeeCents), min: money(s.minDeliveryCents) })}{s.restaurant.deliveryAreaNote ? ` · ${s.restaurant.deliveryAreaNote}` : ""}</p>}
      {mode === "DINE_IN" && <p className="mt-2 text-sm text-black/65">{t("Ordini dal telefono e paghi con carta: il piatto arriva al tuo tavolo.")}</p>}
    </section>
  );
}

export default function Menu() {
  const { t, money, name, error: errText } = useI18n();
  const [menu, setMenu] = useState<MenuCategory[] | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [cats, setCats] = useState(false);
  const [cat, setCat] = useState<string>("");
  const cart = useCart();
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    applyTableFromUrl();
    const want = new URLSearchParams(window.location.search).get("cat");
    if (want) setCat(want);
    Promise.all([api<MenuCategory[]>("/api/menu"), api<AppConfig>("/api/config")])
      .then(([m, c]) => { setMenu(m); setConfig(c); })
      .catch(e => setError(errText(e)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = useMemo(() => new Map((menu ?? []).flatMap(c => c.products).map(p => [p.id, p])), [menu]);
  // Se un piatto è stato tolto dal menu, sparisce dal carrello.
  useEffect(() => { if (menu) cart.lines.forEach(l => { if (!byId.has(l.productId)) cart.setQty(l.productId, 0); }); }, [menu]); // eslint-disable-line react-hooks/exhaustive-deps

  const subtotal = cart.lines.reduce((t, l) => t + (byId.get(l.productId)?.priceCents ?? 0) * l.quantity, 0);
  const q = search.trim().toLowerCase();
  const popular = (menu ?? []).flatMap(c => c.products).filter(p => p.popular);
  // Una sola categoria alla volta: il menu è lungo e così si sfoglia senza scorrere all'infinito.
  const tabs = [...(popular.length ? [{ slug: "popolare", title: t("Scelti per te"), products: popular }] : []),
    ...(menu ?? []).map(c => ({ slug: c.slug, title: name(c.name, c.nameEn, c.nameZh), products: c.products }))];
  const current = tabs.find(x => x.slug === cat) ?? tabs[0];
  const idx = current ? tabs.indexOf(current) : 0;
  const next = tabs[idx + 1];
  const shown = (menu ?? []).map(c => ({ ...c, products: c.products.filter(p => p.name.toLowerCase().includes(q) || (p.nameEn ?? "").toLowerCase().includes(q) || (p.nameZh ?? "").includes(q)) })).filter(c => c.products.length);
  const accepting = config?.settings.acceptingOrders && (config.settings.pickupEnabled || config.settings.deliveryEnabled || config.settings.dineInEnabled);

  function pick(slug: string) {
    setCat(slug); setSearch(""); setCats(false);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  }

  return (
    <div className="pb-28">
      <TestBanner mode={config?.paymentMode} />
      <Brand />
      <Page>
        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
        {!menu && !error && <p className="mt-8 text-center text-black/60">{t("Caricamento del menu…")}</p>}
        {config && !accepting && (
          <p role="status" className="mt-4 rounded-xl bg-gold/20 p-4 font-medium">{t("In questo momento non accettiamo ordini online. Puoi comunque consultare il menu")}{config.settings.restaurant.phone ? t(" o chiamarci al {phone}", { phone: config.settings.restaurant.phone }) : ""}.</p>
        )}
        {config && accepting && <div className="mt-4"><ModeBar config={config} /></div>}

        {menu && current && (
          <>
            <div className="sticky top-0 z-20 -mx-4 mt-3 bg-paper/95 px-4 pb-2 pt-3 backdrop-blur">
              <input className="input" type="search" placeholder={t("Cerca un piatto…")} value={search} onChange={e => setSearch(e.target.value)} aria-label={t("Cerca nel menu")} />
              {!q && (
                <nav className="shrink-0 whitespace-nowrap mt-2 flex items-center gap-2 overflow-x-auto pb-1" aria-label={t("Categorie del menu")}>
                  <button type="button" onClick={() => setCats(true)} className="btn btn-ghost !gap-1 !rounded-full !px-3 !py-1.5 text-sm" aria-haspopup="dialog">
                    <MenuIcon className="h-4 w-4" />{t("Categorie")}
                  </button>
                  {tabs.map(x => (
                    <button key={x.slug} type="button" aria-pressed={x.slug === current.slug} onClick={() => pick(x.slug)}
                      className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium ${x.slug === current.slug ? "border-brand bg-brand text-white" : "border-black/10 bg-white"}`}>
                      {x.title}
                    </button>
                  ))}
                </nav>
              )}
            </div>

            {q ? (
              <>
                {shown.map(c => (
                  <section key={c.id} className="mt-5">
                    <h2 className="text-lg font-bold text-brand">{name(c.name, c.nameEn, c.nameZh)}</h2>
                    <ul className="divide-y divide-black/10">{c.products.map(p => <ProductRow key={p.id} p={p} qty={cart.qty(p.id)} setQty={cart.setQty} />)}</ul>
                  </section>
                ))}
                {shown.length === 0 && <p className="mt-8 text-center text-black/60">{t("Nessun piatto trovato per “{q}”.", { q: search })}</p>}
              </>
            ) : (
              <section className="mt-4" aria-labelledby="cat-title">
                <div ref={topRef} className="scroll-mt-36" />
                <h2 id="cat-title" className="font-display text-2xl font-bold">{current.title} <span className="text-base font-normal text-black/50">· {current.products.length}</span></h2>
                <ul className="divide-y divide-black/10">{current.products.map(p => <ProductRow key={p.id} p={p} qty={cart.qty(p.id)} setQty={cart.setQty} />)}</ul>
                {next && <button type="button" className="btn btn-ghost mt-4 w-full" onClick={() => pick(next.slug)}>{t("Prossima categoria: {name}", { name: next.title })} →</button>}
              </section>
            )}
          </>
        )}
        <p className="mt-8 text-xs text-black/50">{t("Per informazioni su allergeni e ingredienti chiedi al personale prima di ordinare.")}</p>
      </Page>
      <Footer />

      {cats && menu && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center" onMouseDown={e => { if (e.target === e.currentTarget) setCats(false); }}>
          <div role="dialog" aria-modal="true" aria-label={t("Categorie")} className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-paper p-4 pb-8 sm:rounded-3xl">
            <div className="flex items-center justify-between"><h2 className="text-xl font-bold">{t("Categorie")}</h2><button className="btn btn-ghost !px-3 !py-1" onClick={() => setCats(false)} aria-label={t("Chiudi")}>✕</button></div>
            <ul className="mt-3 grid grid-cols-2 gap-2">
              {tabs.map(x => (
                <li key={x.slug}><button type="button" onClick={() => pick(x.slug)} className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-3 text-left text-sm font-medium ${x.slug === current?.slug ? "border-brand bg-brand-light" : "border-black/10 bg-white"}`}>
                  <span>{x.title}</span><span className="text-black/45">{x.products.length}</span></button></li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {accepting && cart.count > 0 && !open && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-black/10 bg-white p-3 pb-[max(.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(0,0,0,.08)]">
          <button className="btn btn-primary mx-auto flex w-full max-w-3xl justify-between" onClick={() => setOpen(true)}>
            <span>{t("Vedi ordine ({n})", { n: cart.count })}</span><span>{money(subtotal)}</span>
          </button>
        </div>
      )}
      {open && config && menu && <Checkout config={config} byId={byId} cart={cart} onClose={() => setOpen(false)} />}
    </div>
  );
}
