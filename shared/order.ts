import { z } from "zod";

export const orderInputSchema = z.object({
  idempotencyKey: z.string().min(8).max(80),
  channel: z.enum(["PICKUP", "DELIVERY"]),
  customerName: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^[+0-9 ()./-]{6,20}$/, "Telefono non valido"),
  email: z.string().trim().email().max(120).optional().or(z.literal("")),
  address: z.string().trim().max(160).optional(),
  city: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(300).optional(),
  scheduledFor: z.string().datetime(),
  privacyAccepted: z.literal(true),
  items: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().min(1).max(20) })).min(1).max(40),
}).superRefine((v, ctx) => {
  if (v.channel === "DELIVERY") {
    if (!v.address || v.address.length < 5) ctx.addIssue({ code: "custom", path: ["address"], message: "Indirizzo di consegna obbligatorio" });
    if (!v.city || v.city.length < 2) ctx.addIssue({ code: "custom", path: ["city"], message: "Città obbligatoria" });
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
  PENDING: "In attesa", PAID: "Pagato", FAILED: "Non riuscito", REFUNDED: "Rimborsato",
};
