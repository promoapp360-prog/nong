import { useI18n } from "@/lib/i18n";

/** Scelta del tavolo da un elenco: solo i numeri che esistono in sala (niente 13 e 27). */
export default function TablePicker({ id, tables, value, onChange }: { id: string; tables: string[]; value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-3">
      <label className="text-sm font-semibold" htmlFor={id}>{t("Numero del tavolo")}</label>
      <select id={id} className="input !w-28 text-center text-lg font-bold" value={tables.includes(value) ? value : ""} onChange={e => onChange(e.target.value)}>
        <option value="">—</option>
        {tables.map(n => <option key={n} value={n}>{n}</option>)}
      </select>
    </div>
  );
}
