import { useEffect, useMemo, useState } from "react";
import { api, type Product } from "@/lib/api";
import { Modal, centsToEuro, euroToCents } from "./ui";
import { photoToBase64 } from "@/lib/image";

type Cat = { id: number; name: string; nameEn: string | null; nameZh?: string | null; slug: string; position: number };
type Prod = Product & { position: number; nameZh?: string | null };
type Data = { categories: Cat[]; products: Prod[] };

function CategoryEditor({ cat, onClose, onSaved }: { cat: Cat | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(cat?.name ?? ""); const [nameEn, setNameEn] = useState(cat?.nameEn ?? ""); const [nameZh, setNameZh] = useState(cat?.nameZh ?? "");
  const [err, setErr] = useState("");
  return (
    <Modal title={cat ? "Modifica categoria" : "Nuova categoria"} onClose={onClose}>
      <form className="mt-4 space-y-3" onSubmit={async e => {
        e.preventDefault(); setErr("");
        try {
          const body = { name: name.trim(), nameEn: nameEn.trim() || null, nameZh: nameZh.trim() || null };
          if (cat) await api(`/api/admin/categories/${cat.id}`, { method: "PATCH", json: body }); else await api("/api/admin/categories", { json: body });
          onSaved();
        } catch (x) { setErr((x as Error).message); }
      }}>
        <div><label className="label" htmlFor="c-name">Nome (italiano)</label><input id="c-name" className="input" value={name} onChange={e => setName(e.target.value)} required autoFocus /></div>
        <div><label className="label" htmlFor="c-en">Nome in inglese</label><input id="c-en" className="input" value={nameEn} onChange={e => setNameEn(e.target.value)} /></div>
        <div><label className="label" htmlFor="c-zh">Nome in cinese 中文名</label><input id="c-zh" lang="zh" className="input" value={nameZh} onChange={e => setNameZh(e.target.value)} /></div>
        {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
        <button className="btn btn-primary w-full">Salva</button>
      </form>
    </Modal>
  );
}

function ProductEditor({ prod, categoryId, categories, onClose, onSaved }: { prod: Prod | null; categoryId: number; categories: Cat[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: prod?.name ?? "", nameEn: prod?.nameEn ?? "", nameZh: prod?.nameZh ?? "", description: prod?.description ?? "", descriptionEn: prod?.descriptionEn ?? "",
    price: prod ? centsToEuro(prod.priceCents) : "", categoryId: prod?.categoryId ?? categoryId,
    allergens: (prod?.allergens ?? []).join(", "), popular: prod?.popular ?? false, available: prod?.available ?? true,
    imageUrl: prod?.imageUrl ?? "",
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF(p => ({ ...p, [k]: v }));
  return (
    <Modal title={prod ? "Modifica piatto" : "Nuovo piatto"} onClose={onClose}>
      <form className="mt-4 space-y-3" onSubmit={async e => {
        e.preventDefault(); setErr("");
        const priceCents = euroToCents(f.price);
        if (!Number.isFinite(priceCents) || priceCents < 0) { setErr("Inserisci un prezzo valido, per esempio 8,50."); return; }
        const body = {
          name: f.name.trim(), nameEn: f.nameEn.trim() || null, nameZh: f.nameZh.trim() || null, description: f.description.trim() || null, descriptionEn: f.descriptionEn.trim() || null,
          priceCents, categoryId: f.categoryId, popular: f.popular, available: f.available, imageUrl: f.imageUrl || null,
          allergens: f.allergens.split(",").map(x => x.trim()).filter(Boolean),
        };
        try {
          if (prod) await api(`/api/admin/products/${prod.id}`, { method: "PATCH", json: body }); else await api("/api/admin/products", { json: body });
          onSaved();
        } catch (x) { setErr((x as Error).message); }
      }}>
        <div><label className="label" htmlFor="p-name">Nome (italiano)</label><input id="p-name" className="input" value={f.name} onChange={e => set("name", e.target.value)} required autoFocus /></div>
        <div><label className="label" htmlFor="p-en">Nome in inglese</label><input id="p-en" className="input" value={f.nameEn} onChange={e => set("nameEn", e.target.value)} /></div>
        <div><label className="label" htmlFor="p-zh">Nome in cinese 中文名 (sito in cinese e ticket di cucina)</label><input id="p-zh" lang="zh" className="input" value={f.nameZh} onChange={e => set("nameZh", e.target.value)} placeholder="es. 椒盐排骨" /></div>
        <div><label className="label" htmlFor="p-desc">Descrizione (facoltativa)</label><textarea id="p-desc" className="input" rows={2} maxLength={400} value={f.description} onChange={e => set("description", e.target.value)} /></div>
        <div><label className="label" htmlFor="p-desc-en">Descrizione in inglese</label><textarea id="p-desc-en" className="input" rows={2} maxLength={400} value={f.descriptionEn} onChange={e => set("descriptionEn", e.target.value)} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="p-price">Prezzo (€)</label><input id="p-price" className="input" inputMode="decimal" value={f.price} onChange={e => set("price", e.target.value)} placeholder="8,50" required /></div>
          <div><label className="label" htmlFor="p-cat">Categoria</label>
            <select id="p-cat" className="input" value={f.categoryId} onChange={e => set("categoryId", Number(e.target.value))}>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        </div>
        <div>
          <span className="label">Foto del piatto (facoltativa)</span>
          <div className="mt-1 flex items-center gap-3">
            {f.imageUrl
              ? <img src={f.imageUrl} alt="" className="h-24 w-24 shrink-0 rounded-xl object-cover ring-1 ring-black/10" />
              : <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-black/5 text-center text-xs text-black/45">Nessuna foto</div>}
            <div className="flex flex-col items-start gap-2">
              <label className={`btn btn-ghost cursor-pointer !py-2 text-sm ${busy ? "pointer-events-none opacity-60" : ""}`}>
                {busy ? "Carico la foto…" : f.imageUrl ? "Cambia foto" : "Carica foto"}
                <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={async e => {
                  const file = e.target.files?.[0]; e.target.value = "";
                  if (!file) return;
                  setErr(""); setBusy(true);
                  try {
                    const data = await photoToBase64(file);
                    const r = await api<{ url: string }>("/api/admin/images", { json: { data } });
                    set("imageUrl", r.url);
                  } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
                }} />
              </label>
              {f.imageUrl && <button type="button" className="text-sm font-semibold text-red-700 underline" onClick={() => set("imageUrl", "")}>Rimuovi foto</button>}
              <p className="text-xs text-black/50">La foto viene salvata premendo «Salva».</p>
            </div>
          </div>
        </div>
        <div><label className="label" htmlFor="p-all">Allergeni (separati da virgola, facoltativi)</label><input id="p-all" className="input" value={f.allergens} onChange={e => set("allergens", e.target.value)} placeholder="glutine, soia, crostacei" /></div>
        <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={f.popular} onChange={e => set("popular", e.target.checked)} />In evidenza («Scelti per te»)</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={f.available} onChange={e => set("available", e.target.checked)} />Disponibile (se spento risulta «Esaurito»)</label>
        {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
        <div className="flex gap-2">
          <button className="btn btn-primary flex-1">Salva</button>
          {prod && <button type="button" className="btn btn-ghost text-red-700" onClick={async () => {
            if (!confirm(`Eliminare «${prod.name}» dal menu? Gli ordini già fatti non cambiano.`)) return;
            try { await api(`/api/admin/products/${prod.id}`, { method: "DELETE", json: {} }); onSaved(); } catch (x) { setErr((x as Error).message); }
          }}>Elimina</button>}
        </div>
      </form>
    </Modal>
  );
}

export default function MenuManager() {
  const [data, setData] = useState<Data | null>(null);
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState("");
  const [editCat, setEditCat] = useState<Cat | "new" | null>(null);
  const [editProd, setEditProd] = useState<{ prod: Prod | null; categoryId: number } | null>(null);

  const load = () => api<Data>("/api/admin/products").then(setData).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const run = async (fn: () => Promise<unknown>) => { try { await fn(); setMsg(""); } catch (e) { setMsg((e as Error).message); } load(); };

  const q = filter.trim().toLowerCase();
  const cats = useMemo(() => [...(data?.categories ?? [])].sort((a, b) => a.position - b.position || a.id - b.id), [data]);
  const prodsOf = (id: number) => (data?.products ?? []).filter(p => p.categoryId === id).sort((a, b) => a.position - b.position || a.id - b.id)
    .filter(p => !q || p.name.toLowerCase().includes(q) || (p.nameEn ?? "").toLowerCase().includes(q));
  if (!data) return <p>{msg || "Caricamento…"}</p>;
  const toggle = (id: number) => setOpen(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const total = data.products.length;

  return (
    <section>
      <div className="flex flex-wrap items-center gap-2">
        <input className="input !w-auto min-w-52 flex-1" type="search" placeholder="Cerca un piatto…" aria-label="Cerca un piatto" value={filter} onChange={e => setFilter(e.target.value)} />
        <button className="btn btn-primary !py-2" onClick={() => setEditCat("new")}>+ Nuova categoria</button>
      </div>
      <p className="mt-2 text-sm text-black/65">{total} piatti in {cats.length} categorie. Apri una categoria per modificare, spostare o aggiungere piatti. «Esaurito» toglie subito il piatto dagli ordini.</p>
      {msg && <p role="alert" className="mt-2 rounded bg-red-50 p-2 text-sm text-red-800">{msg}</p>}

      {cats.map((c, ci) => {
        const list = prodsOf(c.id); const all = data.products.filter(p => p.categoryId === c.id).length;
        if (q && list.length === 0) return null;
        const isOpen = open.has(c.id) || !!q;
        return (
          <div key={c.id} className="card mt-3 overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 p-3">
              <button className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={isOpen} onClick={() => toggle(c.id)}>
                <span aria-hidden className={`transition ${isOpen ? "rotate-90" : ""}`}>▶</span>
                <span className="font-bold">{c.name}</span><span className="text-sm text-black/50">({all})</span>
                {c.nameEn && <span className="hidden truncate text-sm text-black/40 sm:inline">{c.nameEn}</span>}
              </button>
              <button className="btn btn-ghost !px-2.5 !py-1" aria-label={`Sposta su ${c.name}`} disabled={ci === 0 || !!q} onClick={() => run(() => api(`/api/admin/categories/${c.id}/move`, { json: { dir: -1 } }))}>↑</button>
              <button className="btn btn-ghost !px-2.5 !py-1" aria-label={`Sposta giù ${c.name}`} disabled={ci === cats.length - 1 || !!q} onClick={() => run(() => api(`/api/admin/categories/${c.id}/move`, { json: { dir: 1 } }))}>↓</button>
              <button className="btn btn-ghost !px-3 !py-1 text-sm" onClick={() => setEditCat(c)}>Rinomina</button>
              <button className="btn btn-ghost !px-3 !py-1 text-sm text-red-700" onClick={() => {
                if (confirm(`Eliminare la categoria «${c.name}»${all ? ` e i suoi ${all} piatti` : ""}? Non si può annullare. Gli ordini già fatti non cambiano.`)) run(() => api(`/api/admin/categories/${c.id}`, { method: "DELETE", json: {} }));
              }}>Elimina</button>
            </div>
            {isOpen && (
              <div className="border-t border-black/10">
                <ul className="divide-y divide-black/10">
                  {list.map((p, pi) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                      {p.imageUrl
                        ? <img src={p.imageUrl} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-black/10" />
                        : <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-black/5 text-xs text-black/30">—</span>}
                      <div className={`min-w-0 flex-1 ${p.available ? "" : "opacity-55"}`}>
                        <p className="text-sm font-medium">{p.popular && <span title="In evidenza" className="mr-1 text-gold-dark">★</span>}{p.name}{!p.available && <span className="ml-2 rounded bg-black/10 px-1.5 text-xs">Esaurito</span>}</p>
                        {p.nameEn && <p className="truncate text-xs text-black/45">{p.nameEn}</p>}
                      </div>
                      <span className="w-20 text-right font-semibold">{centsToEuro(p.priceCents)} €</span>
                      <button className={`btn !px-3 !py-1 text-sm ${p.available ? "btn-ghost" : "btn-primary"}`} onClick={() => run(() => api(`/api/admin/products/${p.id}`, { method: "PATCH", json: { available: !p.available } }))}>{p.available ? "Segna esaurito" : "Riattiva"}</button>
                      <button className="btn btn-ghost !px-2.5 !py-1" aria-label={`Sposta su ${p.name}`} disabled={pi === 0 || !!q} onClick={() => run(() => api(`/api/admin/products/${p.id}/move`, { json: { dir: -1 } }))}>↑</button>
                      <button className="btn btn-ghost !px-2.5 !py-1" aria-label={`Sposta giù ${p.name}`} disabled={pi === list.length - 1 || !!q} onClick={() => run(() => api(`/api/admin/products/${p.id}/move`, { json: { dir: 1 } }))}>↓</button>
                      <button className="btn btn-ghost !px-3 !py-1 text-sm" onClick={() => setEditProd({ prod: p, categoryId: c.id })}>Modifica</button>
                    </li>
                  ))}
                </ul>
                <div className="p-3"><button className="btn btn-ghost !py-2 text-sm" onClick={() => setEditProd({ prod: null, categoryId: c.id })}>+ Aggiungi un piatto a «{c.name}»</button></div>
              </div>
            )}
          </div>
        );
      })}
      {q && cats.every(c => prodsOf(c.id).length === 0) && <p className="mt-6 text-center text-black/60">Nessun piatto trovato.</p>}

      {editCat && <CategoryEditor cat={editCat === "new" ? null : editCat} onClose={() => setEditCat(null)} onSaved={() => { setEditCat(null); load(); }} />}
      {editProd && <ProductEditor prod={editProd.prod} categoryId={editProd.categoryId} categories={cats} onClose={() => setEditProd(null)}
        onSaved={() => { if (editProd.categoryId) setOpen(o => new Set(o).add(editProd.categoryId)); setEditProd(null); load(); }} />}
    </section>
  );
}
