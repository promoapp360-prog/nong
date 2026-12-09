import { z } from "zod";

export const WEEKDAYS = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"] as const;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const range = z.object({ from: time, to: time });

// Indice 0 = domenica … 6 = sabato. Lista vuota = chiuso.
export const settingsSchema = z.object({
  acceptingOrders: z.boolean(),
  pickupEnabled: z.boolean(),
  deliveryEnabled: z.boolean(),
  dineInEnabled: z.boolean().default(true),   // ordini al tavolo (QR)
  tableCount: z.number().int().min(1).max(200).default(20),
  deliveryFeeCents: z.number().int().min(0).max(5000),
  minDeliveryCents: z.number().int().min(0).max(100000),
  minPickupCents: z.number().int().min(0).max(100000),
  slotMinutes: z.number().int().min(5).max(60),
  maxOrdersPerSlot: z.number().int().min(1).max(100),
  pickupLeadMinutes: z.number().int().min(0).max(240),
  deliveryLeadMinutes: z.number().int().min(0).max(240),
  daysAhead: z.number().int().min(0).max(14),
  hours: z.array(z.array(range).max(3)).length(7),
  restaurant: z.object({
    name: z.string().max(80),
    phone: z.string().max(40),
    address: z.string().max(200),
    deliveryAreaNote: z.string().max(300),
    // Testo «Chi siamo» (italiano e inglese). Se vuoto, il sito mostra un testo generico.
    about: z.string().max(1200).default(""),
    aboutEn: z.string().max(1200).default(""),
  }),
});
export type Settings = z.infer<typeof settingsSchema>;

const lunchEvening = [{ from: "12:00", to: "15:00" }, { from: "18:30", to: "23:30" }];

// Indirizzo, telefono e orari presi da elenchi pubblici (maggio 2026): DA CONFERMARE CON LA CLIENTE.
// VALORI DI PARTENZA DA CONFERMARE CON LA CLIENTE (orari, costo consegna, minimo ordine,
// zona di consegna, telefono, indirizzo). Si modificano da Admin > Impostazioni.
export const DEFAULT_SETTINGS: Settings = {
  acceptingOrders: true,
  pickupEnabled: true,
  deliveryEnabled: true,
  dineInEnabled: true,
  tableCount: 20,
  deliveryFeeCents: 300,
  minDeliveryCents: 1500,
  minPickupCents: 0,
  slotMinutes: 15,
  maxOrdersPerSlot: 6,
  pickupLeadMinutes: 25,
  deliveryLeadMinutes: 45,
  daysAhead: 2,
  hours: [lunchEvening, [], lunchEvening, lunchEvening, lunchEvening, lunchEvening, lunchEvening], // lunedì chiuso
  restaurant: { name: "Nong Jia Le", phone: "+39 393 4848248", address: "Via Sant'Alessandro 2, 21040 Castronno (VA)", deliveryAreaNote: "", about: "", aboutEn: "" },
};
