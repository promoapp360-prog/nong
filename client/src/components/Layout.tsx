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
    <div className="flex overflow-hidden rounded-lg border border-white/40 text-sm font-semibold" role="group" aria-label={t("Lingua")}>
      {(["it", "en"] as const).map(l => (
        <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)}
          className={`px-3 py-1.5 ${lang === l ? "bg-white text-brand" : "bg-transparent text-white hover:bg-white/15"}`}>{l.toUpperCase()}</button>
      ))}
    </div>
  );
}

export function Brand({ small }: { small?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="bg-brand text-white">
      <div className="flex justify-end px-3 pt-3"><LangSwitch /></div>
      <Link href="/" className={`block text-center ${small ? "pb-4 pt-1" : "pb-8 pt-2"}`}>
        <p className="text-xs tracking-[.3em] text-gold">{t("CUCINA TRADIZIONALE CINESE")}</p>
        <span className={`${small ? "text-2xl" : "text-4xl"} block font-extrabold tracking-wide mt-1`}>Nong Jia Le</span>
        {!small && <p className="mt-1 text-white/80 text-sm">{t("Ordina online · ritiro o consegna")}</p>}
      </Link>
    </div>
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
