import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useI18n } from "@/lib/i18n";
import { useMode, type Mode } from "@/lib/mode";
import { useSiteConfig } from "@/lib/config";
import { HomeIcon, InfoIcon, MenuIcon, MODE_ICON, PhoneIcon, PinIcon } from "@/components/icons";

export function TestBanner({ mode }: { mode?: string }) {
  const { t } = useI18n();
  if (mode !== "simulated") return null;
  return (
    <div role="status" className="bg-gold text-ink text-center text-sm font-semibold px-3 py-2">
      {t("MODALITÀ PROVA · i pagamenti sono simulati, nessun addebito reale")}
    </div>
  );
}

/** Bandierine disegnate (le emoji delle bandiere non si vedono su Windows). */
const FLAG: Record<"it" | "en" | "zh", JSX.Element> = {
  it: <svg viewBox="0 0 3 2" aria-hidden><rect width="1" height="2" fill="#009246" /><rect x="1" width="1" height="2" fill="#fff" /><rect x="2" width="1" height="2" fill="#CE2B37" /></svg>,
  en: <svg viewBox="0 0 60 30" aria-hidden><clipPath id="uk-t"><path d="M30,15h30v15zv15h-30zh-30v-15zv-15h30z" /></clipPath><path d="M0,0v30h60v-30z" fill="#012169" /><path d="M0,0 60,30M60,0 0,30" stroke="#fff" strokeWidth="6" /><path d="M0,0 60,30M60,0 0,30" clipPath="url(#uk-t)" stroke="#C8102E" strokeWidth="4" /><path d="M30,0v30M0,15h60" stroke="#fff" strokeWidth="10" /><path d="M30,0v30M0,15h60" stroke="#C8102E" strokeWidth="6" /></svg>,
  zh: <svg viewBox="0 0 30 20" aria-hidden><rect width="30" height="20" fill="#DE2910" /><g fill="#FFDE00"><path d="M5,2.2 5.88,4.79 8.6,4.8 6.42,6.42 7.24,9 5,7.44 2.76,9 3.58,6.42 1.4,4.8 4.12,4.79z" /><circle cx="10" cy="2" r=".8" /><circle cx="12" cy="4" r=".8" /><circle cx="12" cy="7" r=".8" /><circle cx="10" cy="9" r=".8" /></g></svg>,
};
const LANG_NAME = { it: "Italiano", en: "English", zh: "中文" } as const;

/** Scelta della lingua in alto, sempre visibile: tre bandierine. */
function LangSwitch() {
  const { lang, setLang, t } = useI18n();
  return (
    <div className="flex items-center gap-1" role="group" aria-label={t("Lingua")}>
      {(["it", "en", "zh"] as const).map(l => (
        <button key={l} type="button" lang={l === "zh" ? "zh-CN" : l} aria-pressed={lang === l} aria-label={LANG_NAME[l]} title={LANG_NAME[l]} onClick={() => setLang(l)}
          className={`flex h-9 w-9 items-center justify-center rounded-md transition ${lang === l ? "bg-white/25 ring-2 ring-gold" : "opacity-70 hover:opacity-100"}`}>
          <span className="block h-[15px] w-[22px] overflow-hidden rounded-[2px] shadow-sm [&>svg]:h-full [&>svg]:w-full">{FLAG[l]}</span>
        </button>
      ))}
    </div>
  );
}

/** Menu a tendina (hamburger): tutto il sito in un tocco, voci grandi e chiare. */
function SiteMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const [, go] = useLocation();
  const st = useMode();
  const config = useSiteConfig();
  const closeRef = useRef<HTMLButtonElement>(null);
  const s = config?.settings;
  const tel = s?.restaurant.phone?.replace(/[^\d+]/g, "");
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, onClose]);
  if (!open) return null;
  const order = (m: Mode) => { st.setMode(m); onClose(); go("/menu"); };
  const modes = ([["PICKUP", "Ordina da asporto"], ["DELIVERY", "Ordina con consegna"], ["DINE_IN", "Ordina al tavolo"]] as [Mode, string][])
    .filter(([m]) => s ? (m === "PICKUP" ? s.pickupEnabled : m === "DELIVERY" ? s.deliveryEnabled : s.dineInEnabled) : m !== "DINE_IN");
  const row = "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-lg font-semibold text-ink hover:bg-brand-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand";
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={t("Menu del sito")}>
      <button type="button" aria-label={t("Chiudi il menu")} tabIndex={-1} className="absolute inset-0 bg-black/55" onClick={onClose} />
      <div className="absolute right-0 top-0 flex h-full w-[88%] max-w-sm flex-col overflow-y-auto bg-paper p-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <span className="font-display text-xl font-bold text-brand">Nong Jia Le <span lang="zh" className="text-sm text-gold-dark" aria-hidden>农家乐</span></span>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={t("Chiudi il menu")} className="flex h-11 w-11 items-center justify-center rounded-full text-3xl leading-none text-ink hover:bg-black/5">×</button>
        </div>
        <nav className="mt-3 space-y-0.5" aria-label={t("Menu del sito")}>
          <a href="/" className={row} onClick={onClose}><HomeIcon className="h-6 w-6 text-brand" />{t("Home")}</a>
          <Link href="/menu" className={row} onClick={onClose}><MenuIcon className="h-6 w-6 text-brand" />{t("Menu")}</Link>
          <p className="px-3 pb-1 pt-4 text-xs font-bold uppercase tracking-widest text-black/50">{t("Ordina")}</p>
          {modes.map(([m, label]) => { const Icon = MODE_ICON[m]; return (
            <button key={m} type="button" className={row} onClick={() => order(m)}><Icon className="h-6 w-6 text-brand" />{t(label)}</button>); })}
          <p className="px-3 pb-1 pt-4 text-xs font-bold uppercase tracking-widest text-black/50">{t("Il locale")}</p>
          <a href="/#chi-siamo" className={row} onClick={onClose}><InfoIcon className="h-6 w-6 text-brand" />{t("Chi siamo")}</a>
          <a href="/#orari" className={row} onClick={onClose}><PinIcon className="h-6 w-6 text-brand" />{t("Dove siamo e orari")}</a>
          {tel && <a href={`tel:${tel}`} className={row}><PhoneIcon className="h-6 w-6 text-brand" />{t("Chiamaci")}</a>}
        </nav>
      </div>
    </div>
  );
}

export function Brand({ sticky }: { small?: boolean; sticky?: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <header className={`${sticky ? "sticky top-0" : ""} z-30 bg-brand text-white shadow-md`}>
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2.5">
        <Link href="/" className="flex min-w-0 items-baseline gap-2" aria-label="Nong Jia Le · Home">
          <span className="font-display truncate text-xl font-bold tracking-wide">Nong Jia Le</span>
          <span lang="zh" className="hidden text-sm text-gold min-[400px]:inline" aria-hidden>农家乐</span>
        </Link>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          <Link href="/menu" className="hidden rounded-lg bg-gold px-4 py-1.5 text-sm font-bold text-ink hover:brightness-95 sm:inline-block">{t("Ordina")}</Link>
          <LangSwitch />
          <button type="button" onClick={() => setOpen(true)} aria-label={t("Apri il menu del sito")} aria-haspopup="dialog" aria-expanded={open}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/40 hover:bg-white/15"><MenuIcon className="h-7 w-7" /></button>
        </div>
      </div>
      <SiteMenu open={open} onClose={close} />
    </header>
  );
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Pulsante «Installa l'app»: su Android/Chrome usa il prompt del browser, su iPhone mostra le istruzioni. */
export function InstallButton({ className = "btn btn-ghost" }: { className?: string }) {
  const { t } = useI18n();
  const [ev, setEv] = useState<InstallEvent | null>(null);
  const [help, setHelp] = useState(false);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    const onPrompt = (e: Event) => { e.preventDefault(); setEv(e as InstallEvent); };
    const onDone = () => { setInstalled(true); setEv(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onDone);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onDone); };
  }, []);
  if (installed) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (!ev && !ios) return null; // gli altri browser non permettono di installare: il pulsante non serve
  return (
    <div>
      <button type="button" className={className} onClick={async () => { if (ev) { await ev.prompt(); setEv(null); } else setHelp(h => !h); }}>
        {t("Installa l'app")}
      </button>
      {help && <p role="note" className="mt-2 text-sm text-black/70">{t("Su iPhone: tocca il pulsante Condividi e poi «Aggiungi alla schermata Home».")}</p>}
    </div>
  );
}

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="mt-10 border-t border-black/10 px-4 py-6 text-center text-sm text-black/60">
      <nav className="flex flex-wrap justify-center gap-x-5 gap-y-1" aria-label={t("Menu del sito")}>
        <a className="underline" href="/">{t("Home")}</a>
        <a className="underline" href="/#chi-siamo">{t("Chi siamo")}</a>
        <Link href="/menu" className="underline">{t("Menu")}</Link>
        <Link href="/privacy" className="underline">{t("Informativa privacy")}</Link>
        <Link href="/admin" className="underline">{t("Area riservata")}</Link>
      </nav>
      <div className="mt-3 flex justify-center"><InstallButton className="underline" /></div>
      <p className="mt-3">{t("Realizzato da")} <a className="underline" href="https://promoapp.it" target="_blank" rel="noopener noreferrer">PromoApp</a></p>
    </footer>
  );
}

export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return <main className={`mx-auto w-full ${narrow ? "max-w-xl" : "max-w-3xl"} px-4`}>{children}</main>;
}
