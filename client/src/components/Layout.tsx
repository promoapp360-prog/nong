import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { useI18n } from "@/lib/i18n";

export function TestBanner({ mode }: { mode?: string }) {
  const { t } = useI18n();
  if (mode !== "simulated") return null;
  return (
    <div role="status" className="bg-gold text-ink text-center text-sm font-semibold px-3 py-2">
      {t("MODALITÀ PROVA · i pagamenti sono simulati, nessun addebito reale")}
    </div>
  );
}

function LangSwitch() {
  const { lang, setLang, t } = useI18n();
  return (
    <div className="flex overflow-hidden rounded-lg border border-white/40 text-xs font-semibold" role="group" aria-label={t("Lingua")}>
      {(["it", "en"] as const).map(l => (
        <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)}
          className={`px-2.5 py-1 ${lang === l ? "bg-white text-brand" : "bg-transparent text-white hover:bg-white/15"}`}>{l.toUpperCase()}</button>
      ))}
    </div>
  );
}

export function Brand({ sticky }: { small?: boolean; sticky?: boolean }) {
  const { t } = useI18n();
  return (
    <header className={`${sticky ? "sticky top-0" : ""} z-30 bg-brand text-white shadow-md`}>
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2.5">
        <Link href="/" className="flex min-w-0 items-baseline gap-2" aria-label="Nong Jia Le · Home">
          <span className="font-display truncate text-xl font-bold tracking-wide">Nong Jia Le</span>
          <span lang="zh" className="text-sm text-gold" aria-hidden>农家乐</span>
        </Link>
        <nav className="ml-auto flex items-center gap-4 text-sm font-semibold" aria-label={t("Menu del sito")}>
          <a className="hidden hover:text-gold sm:inline" href="/#chi-siamo">{t("Chi siamo")}</a>
          <a className="hidden hover:text-gold sm:inline" href="/#orari">{t("Orari e contatti")}</a>
          <Link href="/menu" className="hover:text-gold">{t("Menu")}</Link>
          <LangSwitch />
        </nav>
      </div>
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
