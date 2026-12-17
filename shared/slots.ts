import type { Settings } from "./settings";
import { addDays, romeParts, romeToDate } from "./time";

export type Channel = "PICKUP" | "DELIVERY";
export type Slot = { time: string; iso: string; available: boolean; reason?: "full" | "past" };

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const toHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Date selezionabili: da oggi fino a daysAhead giorni (ora di Roma). */
export function selectableDates(s: Settings, now: Date) {
  const today = romeParts(now).date;
  return Array.from({ length: s.daysAhead + 1 }, (_, i) => addDays(today, i));
}

/**
 * Fasce orarie di un giorno. `booked` = ordini già assegnati a ogni fascia (chiave ISO).
 * Una fascia è ordinabile se rispetta il preavviso minimo e non ha raggiunto il limite di ordini.
 */
export function slotsForDate(s: Settings, channel: Channel, date: string, now: Date, booked: Map<string, number>): Slot[] {
  const weekday = romeParts(romeToDate(date, "12:00")).weekday;
  const lead = channel === "DELIVERY" ? s.deliveryLeadMinutes : s.pickupLeadMinutes;
  const earliest = now.getTime() + lead * 60000;
  const out: Slot[] = [];
  let ranges = s.hours[weekday] ?? [];
  // Asporto solo da «pickupFrom» fino all'ultima chiusura della giornata (es. dalle 17:30).
  if (channel === "PICKUP" && s.pickupFrom && ranges.length) {
    const close = ranges.reduce((m, r) => Math.max(m, toMin(r.to)), 0);
    ranges = toMin(s.pickupFrom) < close ? [{ from: s.pickupFrom, to: toHHMM(close) }] : [];
  }
  for (const r of ranges) {
    // l'ultima fascia deve iniziare almeno uno slot prima della chiusura
    for (let m = toMin(r.from); m <= toMin(r.to) - s.slotMinutes; m += s.slotMinutes) {
      const time = toHHMM(m);
      const at = romeToDate(date, time);
      const iso = at.toISOString();
      if (at.getTime() < earliest) { out.push({ time, iso, available: false, reason: "past" }); continue; }
      const full = (booked.get(iso) ?? 0) >= s.maxOrdersPerSlot;
      out.push({ time, iso, available: !full, ...(full ? { reason: "full" as const } : {}) });
    }
  }
  return out;
}

export function isValidSlot(s: Settings, channel: Channel, at: Date, now: Date, booked: Map<string, number>) {
  const date = romeParts(at).date;
  return slotsForDate(s, channel, date, now, booked).some(x => x.iso === at.toISOString() && x.available);
}
