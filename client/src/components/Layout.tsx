import type { ReactNode } from "react";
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
    <div className="absolute right-3 top-3 flex overflow-hidden rounded-lg border border-white/40 text-sm font-semibold" role="group" aria-label={t("Lingua")}>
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
    <div className="relative bg-brand text-white">
      <LangSwitch />
      <Link href="/" className={`block text-center ${small ? "py-4" : "py-8"}`}>
        <p className="text-xs tracking-[.3em] text-gold">{t("CUCINA TRADIZIONALE CINESE")}</p>
        <span className={`${small ? "text-2xl" : "text-4xl"} block font-extrabold tracking-wide mt-1`}>Nong Jia Le</span>
        {!small && <p className="mt-1 text-white/80 text-sm">{t("Ordina online · ritiro o consegna")}</p>}
      </Link>
    </div>
  );
}

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="mt-10 border-t border-black/10 px-4 py-6 text-center text-sm text-black/60">
      <p><Link href="/privacy" className="underline">{t("Informativa privacy")}</Link></p>
      <p className="mt-2">{t("Realizzato da")} <a className="underline" href="https://promoapp.it" target="_blank" rel="noopener noreferrer">PromoApp</a></p>
    </footer>
  );
}

export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return <main className={`mx-auto w-full ${narrow ? "max-w-xl" : "max-w-3xl"} px-4`}>{children}</main>;
}
