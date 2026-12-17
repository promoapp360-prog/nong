import { randomBytes, randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { adminUsers, categories, images, orderItems, orders, products, settings as settingsTable, tableSessions } from "@shared/schema";
import { DEFAULT_SETTINGS, settingsSchema, type Settings } from "@shared/settings";
import { isValidSlot, slotsForDate, type Channel } from "@shared/slots";
import { addDays, romeToDate } from "@shared/time";
import { MENU, slugify } from "@shared/menu-data";
import { CATEGORY_EN, ITEM_EN } from "@shared/menu-en";
import { CATEGORY_ZH, ITEM_ZH } from "@shared/menu-zh";
import { MENU_PHOTOS } from "@shared/menu-photos";
import type { OrderInput } from "@shared/order";
import type { Db } from "./db";

/** `code` + `params` permettono al sito di mostrare l'errore nella lingua del cliente. */
export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string, public params?: Record<string, string | number>) { super(message); }
}

/** Un ordine non pagato libera la fascia oraria dopo questo tempo. */
export const HOLD_MINUTES = 35;

// ── Impostazioni ─────────────────────────────────────────
export async function getSettings(db: Db): Promise<Settings> {
  const [row] = await db.select().from(settingsTable).where(eq(settingsTable.key, "app"));
  if (!row) return DEFAULT_SETTINGS;
  const parsed = settingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...(row.value as object) });
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}
export async function saveSettings(db: Db, value: Settings) {
  await db.insert(settingsTable).values({ key: "app", value }).onConflictDoUpdate({ target: settingsTable.key, set: { value } });
}

// ── Fasce orarie ─────────────────────────────────────────
type Tx = Pick<Db, "select" | "insert" | "update" | "execute">;

export async function bookedBySlot(db: Tx, from: Date, to: Date, now: Date) {
  const stale = new Date(now.getTime() - HOLD_MINUTES * 60000);
  const rows = await db.select({ at: orders.scheduledFor }).from(orders).where(and(
    gte(orders.scheduledFor, from), lt(orders.scheduledFor, to),
    ne(orders.status, "CANCELLED"),
    ne(orders.channel, "DINE_IN"), // gli ordini al tavolo non occupano le fasce di ritiro/consegna
    or(ne(orders.status, "AWAITING_PAYMENT"), gte(orders.createdAt, stale)),
  ));
  const map = new Map<string, number>();
  for (const r of rows) { const k = r.at.toISOString(); map.set(k, (map.get(k) ?? 0) + 1); }
  return map;
}

export async function slotsFor(db: Db, channel: Channel, date: string, now: Date) {
  const s = await getSettings(db);
  if (!s.acceptingOrders || (channel === "PICKUP" ? !s.pickupEnabled : !s.deliveryEnabled)) return [];
  const booked = await bookedBySlot(db, romeToDate(date, "00:00"), romeToDate(addDays(date, 1), "00:00"), now);
  return slotsForDate(s, channel, date, now, booked);
}

// ── Menu ─────────────────────────────────────────────────
export async function loadMenu(db: Db) {
  const cats = await db.select().from(categories).orderBy(asc(categories.position), asc(categories.id));
  const prods = await db.select().from(products).orderBy(asc(products.position), asc(products.id));
  return cats.map(c => ({ ...c, products: prods.filter(p => p.categoryId === c.id) })).filter(c => c.products.length > 0);
}

export async function seedMenu(db: Db) {
  const existing = await db.select({ id: categories.id }).from(categories).limit(1);
  if (existing.length) return false;
  for (const [ci, cat] of MENU.entries()) {
    const [row] = await db.insert(categories).values({ name: cat.name, nameEn: CATEGORY_EN[cat.name] ?? null, nameZh: CATEGORY_ZH[cat.name] ?? null, slug: slugify(cat.name), position: ci }).returning();
    await db.insert(products).values(cat.items.map(([name, euro, star], i) => ({
      categoryId: row.id, name, nameEn: ITEM_EN[name] ?? null, nameZh: ITEM_ZH[name] ?? null, priceCents: Math.round(euro * 100), popular: !!star, position: i,
    })));
  }
  return true;
}

/** Aggiunge i nomi inglesi ai piatti già presenti che non ne hanno (non tocca le modifiche fatte da Gestione). */
export async function backfillEnglish(db: Db) {
  const cats = await db.select().from(categories);
  for (const c of cats) if (!c.nameEn && CATEGORY_EN[c.name]) await db.update(categories).set({ nameEn: CATEGORY_EN[c.name] }).where(eq(categories.id, c.id));
  const prods = await db.select().from(products);
  for (const p of prods) if (!p.nameEn && ITEM_EN[p.name]) await db.update(products).set({ nameEn: ITEM_EN[p.name] }).where(eq(products.id, p.id));
}

/** Accesso con sola password: un unico utente di gestione (l'email serve solo come identificativo interno). */
export const ADMIN_ID = "gestione";
export async function setAdminPassword(db: Db, passwordHash: string) {
  await db.insert(adminUsers).values({ email: ADMIN_ID, passwordHash })
    .onConflictDoUpdate({ target: adminUsers.email, set: { passwordHash } });
}

// ── Ordini ───────────────────────────────────────────────
export type CreatedOrder = typeof orders.$inferSelect;

export async function createOrder(db: Db, input: OrderInput, provider: "SIMULATED" | "STRIPE", now: Date) {
  const s = await getSettings(db);
  if (!s.acceptingOrders) throw new HttpError(409, "In questo momento non accettiamo ordini online.", "closed");
  const dineIn = input.channel === "DINE_IN";
  if (input.channel === "PICKUP" && !s.pickupEnabled) throw new HttpError(409, "Il ritiro non è disponibile.", "pickup_off");
  if (input.channel === "DELIVERY" && !s.deliveryEnabled) throw new HttpError(409, "La consegna non è disponibile.", "delivery_off");
  if (dineIn) {
    if (!s.dineInEnabled) throw new HttpError(409, "L'ordinazione al tavolo non è disponibile.", "dinein_off");
    if (!s.tableNumbers.includes(String(Number(input.tableNumber))))
      throw new HttpError(422, "Numero di tavolo non valido.", "table_invalid", { list: s.tableNumbers.join(", ") });
  }
  const at = dineIn ? now : new Date(input.scheduledFor!); // al tavolo: si prepara subito

  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(7001)`); // evita sforamenti di capienza con ordini simultanei
    const [dup] = await tx.select().from(orders).where(eq(orders.idempotencyKey, input.idempotencyKey));
    if (dup) return { order: dup, created: false };

    const ids = [...new Set(input.items.map(i => i.productId))];
    const prods = await tx.select().from(products).where(inArray(products.id, ids));
    const byId = new Map(prods.map(p => [p.id, p]));
    const lines = input.items.map(i => {
      const p = byId.get(i.productId);
      if (!p) throw new HttpError(400, "Un prodotto del carrello non esiste più. Aggiorna il menu.", "product_missing");
      if (!p.available) throw new HttpError(409, `"${p.name}" non è al momento disponibile.`, "product_unavailable", { name: p.name });
      return { p, quantity: i.quantity };
    });
    const subtotal = lines.reduce((t, l) => t + l.p.priceCents * l.quantity, 0);
    const min = input.channel === "DELIVERY" ? s.minDeliveryCents : input.channel === "PICKUP" ? s.minPickupCents : 0;
    if (subtotal < min) throw new HttpError(422, `L'ordine minimo è di ${(min / 100).toFixed(2).replace(".", ",")} €.`, "min_order", { min: min });
    const fee = input.channel === "DELIVERY" ? s.deliveryFeeCents : 0;

    // Al tavolo: apre (o riprende) il tavolo e calcola il coperto.
    let table: { sessionId: number; coverCount: number; personKey: string | null; personNo: number | null } | null = null;
    if (dineIn) {
      const tableNumber = String(Number(input.tableNumber));
      let session = await openTableSession(tx as unknown as Db, tableNumber, now);
      if (!session) {
        if (!input.guests || !input.splitMode) throw new HttpError(422, "Indica quante persone siete e come ordinate.", "table_setup");
        [session] = await tx.insert(tableSessions).values({ tableNumber, guests: input.guests, mode: input.splitMode, openedAt: now }).returning();
      }
      const due = await coverDue(tx as unknown as Db, session, input.personKey ?? null, now);
      table = { sessionId: session.id, coverCount: due.count, personKey: input.personKey ?? null, personNo: due.personNo };
    }
    const cover = (table?.coverCount ?? 0) * s.coverCents;
    const counter = dineIn && input.payAt === "COUNTER";

    if (!dineIn) {
      const booked = await bookedBySlot(tx as unknown as Tx, new Date(at.getTime() - 1), new Date(at.getTime() + 1), now);
      if (!isValidSlot(s, input.channel as Channel, at, now, booked))
        throw new HttpError(409, "L'orario scelto non è più disponibile. Scegline un altro.", "slot_unavailable");
    }

    const [order] = await tx.insert(orders).values({
      id: randomUUID(), publicToken: randomBytes(18).toString("hex"), idempotencyKey: input.idempotencyKey,
      channel: input.channel, tableNumber: dineIn ? String(Number(input.tableNumber)) : null,
      customerName: input.customerName || (dineIn ? `Tavolo ${Number(input.tableNumber)}` : ""), phone: input.phone,
      email: input.email || null, address: input.channel === "DELIVERY" ? input.address : null,
      city: input.channel === "DELIVERY" ? input.city : null, notes: input.notes || null,
      scheduledFor: at, subtotalCents: subtotal, deliveryFeeCents: fee, totalCents: subtotal + fee + cover,
      tableSessionId: table?.sessionId ?? null, coverCount: table?.coverCount ?? 0, coverCents: cover,
      personKey: table?.personKey ?? null, personNo: table?.personNo ?? null,
      // Alla cassa: va subito in cucina, si incassa al banco.
      paymentProvider: counter ? "COUNTER" : provider, ...(counter ? { status: "NEW" } : {}),
      createdAt: now, updatedAt: now,
    }).returning();
    await tx.insert(orderItems).values(lines.map(l => ({
      orderId: order.id, productId: l.p.id, name: l.p.name, nameEn: l.p.nameEn, nameZh: l.p.nameZh, unitCents: l.p.priceCents, quantity: l.quantity,
    })));
    return { order, created: true };
  });
}

export async function orderWithItems(db: Db, id: string) {
  const [order] = await db.select().from(orders).where(eq(orders.id, id));
  if (!order) return null;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id)).orderBy(asc(orderItems.id));
  return { order, items };
}

/** Segna pagato una sola volta (idempotente): la riga passa da PENDING a PAID in un'unica UPDATE. */
export async function markPaid(db: Db, orderId: string, ref: string | null, now: Date) {
  const rows = await db.update(orders).set({
    paymentStatus: "PAID", paidAt: now, updatedAt: now, ...(ref ? { paymentRef: ref } : {}),
    status: sql`case when ${orders.status} = 'AWAITING_PAYMENT' then 'NEW' else ${orders.status} end`,
  }).where(and(eq(orders.id, orderId), eq(orders.paymentStatus, "PENDING"))).returning();
  return rows[0] ?? null;
}

export async function markPaymentFailed(db: Db, orderId: string, now: Date) {
  const rows = await db.update(orders).set({ paymentStatus: "FAILED", status: "CANCELLED", updatedAt: now })
    .where(and(eq(orders.id, orderId), eq(orders.paymentStatus, "PENDING"), eq(orders.status, "AWAITING_PAYMENT"))).returning();
  return rows[0] ?? null;
}

/** Libera gli ordini mai pagati scaduti. Richiamata quando si legge la lista ordini. */
export async function expireStale(db: Db, now: Date) {
  const stale = new Date(now.getTime() - HOLD_MINUTES * 60000);
  await db.update(orders).set({ status: "CANCELLED", paymentStatus: "FAILED", updatedAt: now })
    .where(and(eq(orders.status, "AWAITING_PAYMENT"), eq(orders.paymentStatus, "PENDING"), lt(orders.createdAt, stale)));
}

export const NEXT_STATUS: Record<string, string[]> = {
  NEW: ["PREPARING", "CANCELLED"],
  PREPARING: ["READY", "CANCELLED"],
  READY: ["COMPLETED", "CANCELLED"],
};

export async function changeStatus(db: Db, id: string, to: string, now: Date) {
  const data = await orderWithItems(db, id);
  if (!data) throw new HttpError(404, "Ordine non trovato");
  if (!NEXT_STATUS[data.order.status]?.includes(to)) throw new HttpError(409, "Cambio di stato non consentito");
  const patch: Partial<typeof orders.$inferInsert> = { status: to, updatedAt: now };
  let refundNeeded = false;
  if (to === "CANCELLED" && data.order.paymentStatus === "PAID") {
    if (data.order.paymentProvider === "SIMULATED") patch.paymentStatus = "REFUNDED";
    else refundNeeded = true; // il rimborso reale si fa dalla dashboard Stripe
  }
  const [row] = await db.update(orders).set(patch).where(and(eq(orders.id, id), eq(orders.status, data.order.status))).returning();
  if (!row) throw new HttpError(409, "L'ordine è stato modificato da un altro dispositivo. Ricarica.");
  return { order: row, refundNeeded };
}

// ---- Foto dei piatti ----

/** Foto fornite dal locale, copiate in client/public/photos. Si assegnano una volta sola (poi Gestione le cambia da Admin). */
export const DEFAULT_PHOTOS: Record<string, string> = {
  "Costine di maiale sale e pepe": "/photos/costine-sale-e-pepe.jpg",
  "Pollo in pentola (piccante)": "/photos/pollo-in-pentola.jpg",
  "Granchio in pentola (piccante)": "/photos/granchio-in-pentola.jpg",
  "Cetrioli con salsa": "/photos/cetrioli-con-salsa.jpg",
  "Uova centenarie con doufu": "/photos/uova-centenarie-con-doufu.jpg",
};
// Lotti di foto iniziali: ognuno si applica una sola volta (segnato in settings), solo ai piatti senza foto.
const PHOTO_BATCHES: { marker: string; photos: Record<string, string> }[] = [
  { marker: "marker:defaultPhotosV1", photos: DEFAULT_PHOTOS },
  { marker: "marker:defaultPhotosV2", photos: MENU_PHOTOS },
];

/** Assegna le foto iniziali ai piatti che non ne hanno. Se Gestione le toglie o le cambia, non vengono rimesse. */
export async function applyDefaultPhotos(db: Db) {
  const any = await db.select({ id: products.id }).from(products).limit(1);
  if (!any.length) return 0; // menu ancora vuoto: si riproverà al prossimo avvio
  let total = 0;
  for (const { marker, photos } of PHOTO_BATCHES) {
    const [done] = await db.select().from(settingsTable).where(eq(settingsTable.key, marker));
    if (done) continue;
    let n = 0;
    for (const [name, url] of Object.entries(photos)) {
      const rows = await db.update(products).set({ imageUrl: url }).where(and(eq(products.name, name), isNull(products.imageUrl))).returning({ id: products.id });
      n += rows.length;
    }
    await db.insert(settingsTable).values({ key: marker, value: { at: new Date().toISOString(), n } }).onConflictDoNothing();
    total += n;
  }
  return total;
}

const UPLOAD_URL = /^\/api\/images\/(\d+)$/;

/** Toglie dal database una foto caricata che non è più usata da nessun piatto. */
export async function dropImageIfUnused(db: Db, url: string | null | undefined) {
  const m = url ? UPLOAD_URL.exec(url) : null;
  if (!m) return;
  const used = await db.select({ id: products.id }).from(products).where(eq(products.imageUrl, url!)).limit(1);
  if (!used.length) await db.delete(images).where(eq(images.id, Number(m[1])));
}

/** Foto caricate e mai salvate su un piatto (per esempio finestra chiusa senza salvare), vecchie di oltre un giorno. */
export async function sweepUnusedImages(db: Db) {
  await db.execute(sql`delete from images where created_at < now() - interval '1 day' and not exists (select 1 from products where products.image_url = '/api/images/' || images.id::text)`);
}

/** Riconosce il formato dai primi byte (non ci si fida del tipo dichiarato dal browser). */
export function sniffImage(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

const ZH_MARKER = "marker:chineseNamesV1";
/** Una sola volta: aggiunge i nomi cinesi a categorie e piatti che non li hanno (non tocca quelli scritti da Gestione). */
export async function applyChineseNames(db: Db) {
  const [done] = await db.select().from(settingsTable).where(eq(settingsTable.key, ZH_MARKER));
  if (done) return 0;
  const any = await db.select({ id: products.id }).from(products).limit(1);
  if (!any.length) return 0;
  let n = 0;
  for (const [name, zh] of Object.entries(CATEGORY_ZH)) n += (await db.update(categories).set({ nameZh: zh }).where(and(eq(categories.name, name), isNull(categories.nameZh))).returning({ id: categories.id })).length;
  for (const [name, zh] of Object.entries(ITEM_ZH)) n += (await db.update(products).set({ nameZh: zh }).where(and(eq(products.name, name), isNull(products.nameZh))).returning({ id: products.id })).length;
  await db.insert(settingsTable).values({ key: ZH_MARKER, value: { at: new Date().toISOString(), n } }).onConflictDoNothing();
  return n;
}

// ── Tavoli aperti ───────────────────────────────────────
export const TABLE_SESSION_HOURS = 4;

/** Il tavolo aperto (non chiuso e aperto da meno di 4 ore). Quelli scaduti si chiudono qui, senza processi in background. */
export async function openTableSession(db: Db, tableNumber: string, now: Date) {
  const limit = new Date(now.getTime() - TABLE_SESSION_HOURS * 3600_000);
  await db.update(tableSessions).set({ status: "CLOSED", closedAt: now })
    .where(and(eq(tableSessions.status, "OPEN"), lt(tableSessions.openedAt, limit)));
  const [s] = await db.select().from(tableSessions)
    .where(and(eq(tableSessions.tableNumber, tableNumber), eq(tableSessions.status, "OPEN"))).orderBy(desc(tableSessions.id)).limit(1);
  return s ?? null;
}

/** Ordini del tavolo che contano: pagati, alla cassa, o in attesa di pagamento da poco. */
function activeTableOrders(db: Db, sessionId: number, now: Date) {
  const stale = new Date(now.getTime() - HOLD_MINUTES * 60000);
  return db.select({ coverCount: orders.coverCount, personKey: orders.personKey, personNo: orders.personNo }).from(orders).where(and(
    eq(orders.tableSessionId, sessionId), ne(orders.status, "CANCELLED"),
    or(ne(orders.status, "AWAITING_PAYMENT"), gte(orders.createdAt, stale)),
  ));
}

/** Quanti coperti paga questo ordine.
 *  - capotavola (SHARED): tutte le persone, una volta sola per il tavolo;
 *  - ognuno per sé (SPLIT): 1 coperto per telefono, una volta sola. */
export async function coverDue(db: Db, session: typeof tableSessions.$inferSelect, personKey: string | null, now: Date) {
  const list = await activeTableOrders(db, session.id, now);
  if (session.mode === "SHARED") {
    const paid = list.reduce((t, o) => t + o.coverCount, 0);
    return { count: paid > 0 ? 0 : session.guests, personNo: null as number | null };
  }
  const mine = personKey ? list.filter(o => o.personKey === personKey) : [];
  const count = mine.some(o => o.coverCount > 0) ? 0 : 1;
  const known = mine.find(o => o.personNo)?.personNo;
  const personNo = known ?? (new Set(list.map(o => o.personKey ?? "")).size + 1);
  return { count, personNo };
}

export async function closeTableSession(db: Db, id: number, now: Date) {
  const [s] = await db.update(tableSessions).set({ status: "CLOSED", closedAt: now }).where(eq(tableSessions.id, id)).returning();
  return s ?? null;
}

/** Tavoli aperti con il riepilogo degli ordini (per Admin). */
export async function listOpenTables(db: Db, now: Date) {
  const limit = new Date(now.getTime() - TABLE_SESSION_HOURS * 3600_000);
  const sessions = await db.select().from(tableSessions)
    .where(and(eq(tableSessions.status, "OPEN"), gte(tableSessions.openedAt, limit))).orderBy(asc(tableSessions.openedAt));
  if (!sessions.length) return [];
  const rows = await db.select().from(orders).where(and(inArray(orders.tableSessionId, sessions.map(s => s.id)), ne(orders.status, "CANCELLED")));
  return sessions.map(s => {
    const mine = rows.filter(o => o.tableSessionId === s.id && o.status !== "AWAITING_PAYMENT");
    return {
      ...s, orders: mine.length,
      paidCents: mine.filter(o => o.paymentStatus === "PAID").reduce((t, o) => t + o.totalCents, 0),
      counterCents: mine.filter(o => o.paymentStatus !== "PAID").reduce((t, o) => t + o.totalCents, 0),
      covers: mine.reduce((t, o) => t + o.coverCount, 0),
    };
  });
}
