import { useEffect, useRef, type ReactNode } from "react";

export const euroToCents = (v: string) => Math.round(parseFloat(v.replace(",", ".")) * 100);
export const centsToEuro = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/** Finestra sopra la pagina (Esc o clic fuori per chiudere). */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-paper p-5 pb-8 outline-none sm:rounded-3xl">
        <div className="flex items-center justify-between"><h2 className="text-xl font-bold">{title}</h2><button className="btn btn-ghost !px-3 !py-1" onClick={onClose} aria-label="Chiudi">✕</button></div>
        {children}
      </div>
    </div>
  );
}
