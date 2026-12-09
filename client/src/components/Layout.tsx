import type { ReactNode } from "react";
import { Link } from "wouter";

export function TestBanner({ mode }: { mode?: string }) {
  if (mode !== "simulated") return null;
  return (
    <div role="status" className="bg-gold text-ink text-center text-sm font-semibold px-3 py-2">
      MODALITÀ PROVA · i pagamenti sono simulati, nessun addebito reale
    </div>
  );
}

export function Brand({ small }: { small?: boolean }) {
  return (
    <Link href="/" className="block">
      <div className={`bg-brand text-white text-center ${small ? "py-4" : "py-8"}`}>
        <p className="text-xs tracking-[.3em] text-gold">CUCINA TRADIZIONALE CINESE</p>
        <h1 className={`${small ? "text-2xl" : "text-4xl"} font-extrabold tracking-wide mt-1`}>Nong Jia Le</h1>
        {!small && <p className="mt-1 text-white/80 text-sm">Ordina online · ritiro o consegna</p>}
      </div>
    </Link>
  );
}

export function Footer() {
  return (
    <footer className="mt-10 border-t border-black/10 px-4 py-6 text-center text-sm text-black/60">
      <p><Link href="/privacy" className="underline">Informativa privacy</Link></p>
      <p className="mt-2">Realizzato da <a className="underline" href="https://promoapp.it" target="_blank" rel="noopener noreferrer">PromoApp</a></p>
    </footer>
  );
}

export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return <main className={`mx-auto w-full ${narrow ? "max-w-xl" : "max-w-3xl"} px-4`}>{children}</main>;
}
