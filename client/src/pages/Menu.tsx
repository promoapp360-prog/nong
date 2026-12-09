import { useEffect, useMemo, useRef, useState } from "react";
import { api, type AppConfig, type MenuCategory, type Product } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { Brand, Footer, Page, TestBanner } from "@/components/Layout";
import Checkout from "@/components/Checkout";
import { useI18n } from "@/lib/i18n";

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

function ProductRow({ p, qty, setQty }: { p: Product; qty: number; setQty: (id: number, n: number) => void }) {
  const { t, money, name } = useI18n();
  const title = name(p.name, p.nameEn);
  const desc = name(p.description ?? "", p.descriptionEn);
  return (
    <li className={`flex items-start justify-between gap-3 py-3 ${p.available ? "" : "opacity-50"}`}>
      <div className="min-w-0">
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

export default function Menu() {
  const { t, money, name, error: errText } = useI18n();
  const [menu, setMenu] = useState<MenuCategory[] | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const cart = useCart();
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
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
  const shown = (menu ?? []).map(c => ({ ...c, products: c.products.filter(p => !q || p.name.toLowerCase().includes(q) || (p.nameEn ?? "").toLowerCase().includes(q)) })).filter(c => c.products.length);
  const accepting = config?.settings.acceptingOrders && (config.settings.pickupEnabled || config.settings.deliveryEnabled);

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
        {config && accepting && (
          <p className="mt-4 text-center text-sm text-black/70">
            {config.settings.pickupEnabled && t("Ritiro")}{config.settings.pickupEnabled && config.settings.deliveryEnabled && t(" e ")}{config.settings.deliveryEnabled && t("consegna a domicilio")}{t(" · pagamento con carta online")}
          </p>
        )}

        {menu && (
          <>
            <div className="sticky top-0 z-20 -mx-4 bg-paper/95 px-4 pb-2 pt-3 backdrop-blur">
              <input className="input" type="search" placeholder={t("Cerca un piatto…")} value={search} onChange={e => setSearch(e.target.value)} aria-label={t("Cerca nel menu")} />
              {!q && (
                <nav className="mt-2 flex gap-2 overflow-x-auto pb-1" aria-label={t("Categorie del menu")}>
                  {popular.length > 0 && <a className="whitespace-nowrap rounded-full bg-gold px-3 py-1.5 text-sm font-semibold" href="#sec-popolare">{t("Scelti per te")}</a>}
                  {menu.map(c => (
                    <a key={c.id} className="whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-sm font-medium border border-black/10"
                      href={`#sec-${c.slug}`} onClick={e => { e.preventDefault(); sectionRefs.current[c.slug]?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
                      {name(c.name, c.nameEn)}
                    </a>
                  ))}
                </nav>
              )}
            </div>

            {!q && popular.length > 0 && (
              <section id="sec-popolare" className="scroll-mt-32 mt-4">
                <h2 className="text-xl font-bold">{t("Scelti per te")}</h2>
                <ul className="divide-y divide-black/10">{popular.map(p => <ProductRow key={p.id} p={p} qty={cart.qty(p.id)} setQty={cart.setQty} />)}</ul>
              </section>
            )}
            {shown.map(c => (
              <section key={c.id} id={`sec-${c.slug}`} ref={el => { sectionRefs.current[c.slug] = el; }} className="scroll-mt-32 mt-6">
                <h2 className="text-xl font-bold">{name(c.name, c.nameEn)}</h2>
                <ul className="divide-y divide-black/10">{c.products.map(p => <ProductRow key={p.id} p={p} qty={cart.qty(p.id)} setQty={cart.setQty} />)}</ul>
              </section>
            ))}
            {q && shown.length === 0 && <p className="mt-8 text-center text-black/60">{t("Nessun piatto trovato per “{q}”.", { q: search })}</p>}
          </>
        )}
        <p className="mt-8 text-xs text-black/50">{t("Per informazioni su allergeni e ingredienti chiedi al personale prima di ordinare.")}</p>
      </Page>
      <Footer />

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
