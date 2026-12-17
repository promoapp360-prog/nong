import { z } from "zod";

const PHONE = /^[+0-9 ()./-]{6,20}$/;
export const orderInputSchema = z.object({
  idempotencyKey: z.string().min(8).max(80),
  channel: z.enum(["PICKUP", "DELIVERY", "DINE_IN"]),
  customerName: z.string().trim().max(80).default(""),
  phone: z.string().trim().max(20).default(""),
  email: z.string().trim().email().max(120).optional().or(z.literal("")),
  address: z.string().trim().max(160).optional(),
  city: z.string().trim().max(80).optional(),
  tableNumber: z.string().trim().regex(/^\d{1,3}$/, "Numero di tavolo non valido").optional(),
  notes: z.string().trim().max(300).optional(),
  guests: z.number().int().min(1).max(30).optional(),          // solo a chi apre il tavolo
  splitMode: z.enum(["SHARED", "SPLIT"]).optional(),
  personKey: z.string().regex(/^[A-Za-z0-9-]{8,64}$/).optional(), // identifica il telefono al tavolo
  payAt: z.enum(["CARD", "COUNTER"]).default("CARD"),             // alla cassa: solo al tavolo
  scheduledFor: z.string().datetime().optional(), // non serve al tavolo: si prepara subito
  privacyAccepted: z.literal(true),
  items: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().min(1).max(20) })).min(1).max(40),
}).superRefine((v, ctx) => {
  const bad = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  if (v.payAt === "COUNTER" && v.channel !== "DINE_IN") bad("payAt", "Il pagamento alla cassa è solo per gli ordini al tavolo");
  if (v.channel === "DINE_IN") {
    if (!v.tableNumber) bad("tableNumber", "Indica il numero del tavolo");
    if (v.phone && !PHONE.test(v.phone)) bad("phone", "Telefono non valido");
    return;
  }
  if (v.customerName.length < 2) bad("customerName", "Inserisci il nome");
  if (!PHONE.test(v.phone)) bad("phone", "Telefono non valido");
  if (!v.scheduledFor) bad("scheduledFor", "Scegli l'orario");
  if (v.channel === "DELIVERY") {
    if (!v.address || v.address.length < 5) bad("address", "Indirizzo di consegna obbligatorio");
    if (!v.city || v.city.length < 2) bad("city", "Città obbligatoria");
  }
});
export type OrderInput = z.infer<typeof orderInputSchema>;

export const STATUS_LABEL: Record<string, string> = {
  AWAITING_PAYMENT: "In attesa di pagamento",
  NEW: "Nuovo",
  PREPARING: "In preparazione",
  READY: "Pronto",
  COMPLETED: "Completato",
  CANCELLED: "Annullato",
};
export const PAYMENT_LABEL: Record<string, string> = {
  PENDING: "In attesa", COUNTER: "Da pagare alla cassa", PAID: "Pagato", FAILED: "Non riuscito", REFUNDED: "Rimborsato",
};
