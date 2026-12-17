import express, { type NextFunction, type Request, type Response } from "express";
import session from "express-session";
import bcrypt from "bcryptjs";
import { and, asc, desc, eq, gte, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { adminUsers, categories, images, orderItems, orders, products, tableSessions } from "@shared/schema";
import { orderInputSchema } from "@shared/order";
import { slugify } from "@shared/menu-data";
import { settingsSchema } from "@shared/settings";
import { selectableDates } from "@shared/slots";
import type { Db } from "./db";
import { handleStripeEvent, startPayment, verifyStripeSignature, type PaymentConfig } from "./payments";
import {
  ADMIN_ID, HttpError, changeStatus, createOrder, expireStale, getSettings, loadMenu, orderWithItems,
  markPaid, saveSettings, slotsFor, dropImageIfUnused, sniffImage, sweepUnusedImages,
  openTableSession, coverDue, closeTableSession, listOpenTables,
} from "./services";

export type AppOptions = {
  db: Db;
  payments: PaymentConfig;
  sessionStore?: session.Store;
  sessionSecret: string;
  secureCookies?: boolean;
  now?: () => Date;
  fetchImpl?: Parameters<typeof startPayment>[3];
  orderRateLimit?: number; // ordini per IP ogni 10 minuti
};

declare module "express-session" { interface SessionData { adminId?: number; email?: string } }

const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };

/** Limitatore semplice in memoria (sufficiente per un singolo processo). */
function limiter(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (req: Request, _res: Response, next: NextFunction) => {
    const key = req.ip || "x"; const t = Date.now();
    const h = hits.get(key);
    if (!h || h.reset < t) hits.set(key, { n: 1, reset: t + windowMs });
    else if (++h.n > max) return next(new HttpError(429, "Troppe richieste. Riprova tra qualche minuto."));
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < t) hits.delete(k);
    next();
  };
}

const publicOrder = (data: NonNullable<Awaited<ReturnType<typeof orderWithItems>>>) => ({
  id: data.order.id, number: data.order.number, channel: data.order.channel, status: data.order.status,
  paymentStatus: data.order.paymentStatus, paymentProvider: data.order.paymentProvider,
  paymentUrl: data.order.status === "AWAITING_PAYMENT" && data.order.paymentStatus === "PENDING" ? data.order.paymentUrl : null,
  customerName: data.order.customerName, tableNumber: data.order.tableNumber, address: data.order.address, city: data.order.city,
  scheduledFor: data.order.scheduledFor, subtotalCents: data.order.subtotalCents,
  deliveryFeeCents: data.order.deliveryFeeCents, totalCents: data.order.totalCents, notes: data.order.notes,
  coverCount: data.order.coverCount, coverCents: data.order.coverCents, personNo: data.order.personNo,
  items: data.items.map(i => ({ name: i.name, nameEn: i.nameEn, nameZh: i.nameZh, unitCents: i.unitCents, quantity: i.quantity })),
});

async function authorizedOrder(db: Db, req: Request) {
  const data = await orderWithItems(db, String(req.params.id));
  const token = String(req.query.t ?? req.body?.token ?? "");
  if (!data || token.length < 10 || token !== data.order.publicToken) throw new HttpError(404, "Ordine non trovato", "order_not_found");
  return data;
}

export function createApp(opts: AppOptions) {
  const { db, payments } = opts;
  const now = opts.now ?? (() => new Date());
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    next();
  });

  app.get("/api/health", (_req, res) => { res.json({ ok: true }); });

  // Il webhook Stripe richiede il corpo grezzo per verificare la firma: va registrato PRIMA di express.json().
  app.post("/api/stripe/webhook", express.raw({ type: "*/*", limit: "1mb" }), wrap(async (req, res) => {
    if (payments.mode !== "stripe") throw new HttpError(404, "Non attivo");
    if (!verifyStripeSignature(req.body, req.header("stripe-signature"), payments.webhookSecret))
      throw new HttpError(400, "Firma non valida");
    const event = JSON.parse((req.body as Buffer).toString("utf8"));
    res.json({ received: true, result: await handleStripeEvent(db, event, now()) });
  }));

  // Le foto dei piatti arrivano come JSON (base64) già ridotte dal browser: solo questa rotta accetta corpi più grandi.
  app.use("/api/admin/images", express.json({ limit: "3mb" }));
  app.use(express.json({ limit: "100kb" }));
  app.use(session({
    store: opts.sessionStore, secret: opts.sessionSecret, name: "nong_admin", resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax", secure: !!opts.secureCookies, maxAge: 12 * 3600 * 1000 },
  }));

  // ── Pubblico ──────────────────────────────────────────
  app.get("/api/config", wrap(async (_req, res) => {
    const s = await getSettings(db);
    res.json({ paymentMode: payments.mode, settings: s, dates: selectableDates(s, now()) });
  }));
  app.get("/api/menu", wrap(async (_req, res) => { res.json(await loadMenu(db)); }));
  // Foto caricate da Gestione: l'id non viene mai riusato, quindi si può tenere in cache a lungo.
  app.get("/api/images/:id", wrap(async (req, res) => {
    const id = Number(req.params.id);
    const [img] = Number.isInteger(id) ? await db.select().from(images).where(eq(images.id, id)) : [];
    if (!img) throw new HttpError(404, "Foto non trovata");
    res.setHeader("Content-Type", img.mime);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(Buffer.from(img.data));
  }));

  app.get("/api/slots", wrap(async (req, res) => {
    const q = z.object({ channel: z.enum(["PICKUP", "DELIVERY"]), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).safeParse(req.query);
    if (!q.success) throw new HttpError(400, "Parametri non validi");
    const s = await getSettings(db);
    if (!selectableDates(s, now()).includes(q.data.date)) return res.json([]);
    res.json(await slotsFor(db, q.data.channel, q.data.date, now()));
  }));

  app.post("/api/orders", limiter(opts.orderRateLimit ?? 15, 10 * 60000), wrap(async (req, res) => {
    const parsed = orderInputSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message || "Dati non validi", "invalid_data");
    const provider = payments.mode === "stripe" ? "STRIPE" : "SIMULATED";
    const { order, created } = await createOrder(db, parsed.data, provider, now());
    // Alla cassa: nessun pagamento online, si va diretti allo stato dell'ordine.
    if (order.paymentProvider === "COUNTER") return res.status(created ? 201 : 200).json({ id: order.id, token: order.publicToken, redirectUrl: `/ordine/${order.id}?t=${order.publicToken}` });
    if (!created) return res.json({ id: order.id, token: order.publicToken, redirectUrl: order.paymentUrl ?? `/pagamento/${order.id}?t=${order.publicToken}` });
    const data = (await orderWithItems(db, order.id))!;
    try {
      const started = await startPayment(payments, data.order, data.items, opts.fetchImpl);
      await db.update(orders).set({ paymentRef: started.ref, paymentUrl: started.redirectUrl }).where(eq(orders.id, order.id));
      res.status(201).json({ id: order.id, token: order.publicToken, redirectUrl: started.redirectUrl });
    } catch (e) {
      await db.update(orders).set({ status: "CANCELLED", paymentStatus: "FAILED", updatedAt: now() }).where(eq(orders.id, order.id));
      throw e;
    }
  }));

  // Stato del tavolo per chi scansiona il QR: aperto o no, quante persone, come ordinano e quanti coperti pagherebbe.
  app.get("/api/tables/:n", wrap(async (req, res) => {
    const s = await getSettings(db);
    const n = String(Number(req.params.n));
    if (!s.tableNumbers.includes(n)) throw new HttpError(404, "Tavolo non trovato", "table_invalid", { list: s.tableNumbers.join(", ") });
    const person = /^[A-Za-z0-9-]{8,64}$/.test(String(req.query.person ?? "")) ? String(req.query.person) : null;
    const session = await openTableSession(db, n, now());
    const due = session ? await coverDue(db, session, person, now()) : null;
    res.json({ table: n, coverCents: s.coverCents, session: session ? { guests: session.guests, mode: session.mode, coverCount: due!.count } : null });
  }));

  app.get("/api/orders/:id", wrap(async (req, res) => { res.json(publicOrder(await authorizedOrder(db, req))); }));

  // Solo con PAYMENTS_MODE=simulated: nessun addebito, nessun dato di carta.
  app.post("/api/orders/:id/simulate-payment", wrap(async (req, res) => {
    if (payments.mode !== "simulated") throw new HttpError(404, "Non disponibile");
    const body = z.object({ outcome: z.enum(["success", "failure"]) }).safeParse(req.body);
    if (!body.success) throw new HttpError(400, "Richiesta non valida");
    const data = await authorizedOrder(db, req);
    if (data.order.paymentProvider !== "SIMULATED") throw new HttpError(404, "Non disponibile");
    if (data.order.status !== "AWAITING_PAYMENT") {
      if (data.order.paymentStatus === "PAID") return res.json({ ok: true, already: true });
      throw new HttpError(409, "Ordine scaduto o annullato. Rifai l'ordine.", "order_expired");
    }
    if (body.data.outcome === "failure") return res.status(402).json({ ok: false, error: "Carta rifiutata (simulazione). Puoi riprovare.", code: "card_declined" });
    await markPaid(db, data.order.id, `SIM-${data.order.number}`, now());
    res.json({ ok: true });
  }));

  // ── Admin ─────────────────────────────────────────────
  const loginLimit = limiter(10, 15 * 60000);
  app.post("/api/admin/login", loginLimit, wrap(async (req, res) => {
    const b = z.object({ password: z.string().min(1).max(200) }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, "Inserisci la password");
    const [u] = await db.select().from(adminUsers).where(eq(adminUsers.email, ADMIN_ID));
    // confronto eseguito anche senza utente, per non rivelare con i tempi se l'accesso è già configurato
    const ok = await bcrypt.compare(b.data.password, u?.passwordHash ?? "$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali");
    if (!u || !ok) throw new HttpError(401, "Password errata");
    await new Promise<void>((resolve, reject) => req.session.regenerate(e => e ? reject(e) : resolve()));
    req.session.adminId = u.id; req.session.email = u.email;
    res.json({ ok: true });
  }));
  app.post("/api/admin/logout", (req, res) => { req.session.destroy(() => res.json({ ok: true })); });
  app.get("/api/admin/me", (req, res) => {
    if (!req.session.adminId) return res.status(401).json({ error: "Non autenticato" });
    res.json({ ok: true });
  });

  const admin = express.Router();
  admin.use((req, _res, next) => {
    if (!req.session.adminId) return next(new HttpError(401, "Non autenticato"));
    // Difesa CSRF: le modifiche accettano solo JSON (i form cross-site non possono inviarlo senza preflight).
    if (req.method !== "GET" && !req.is("application/json")) return next(new HttpError(415, "Richiesta non valida"));
    next();
  });

  admin.get("/orders", wrap(async (req, res) => {
    await expireStale(db, now());
    const scope = req.query.scope === "done" ? "done" : "open";
    const since = new Date(now().getTime() - 3 * 86400000);
    const rows = await db.select().from(orders).where(scope === "open"
      ? or(inArray(orders.status, ["NEW", "PREPARING", "READY"]), and(eq(orders.status, "CANCELLED"), eq(orders.paymentStatus, "PAID")))
      : and(inArray(orders.status, ["COMPLETED", "CANCELLED"]), gte(orders.createdAt, since)))
      .orderBy(scope === "open" ? asc(orders.scheduledFor) : desc(orders.createdAt)).limit(200);
    const items = rows.length ? await db.select({ orderId: orderItems.orderId, name: orderItems.name, unitCents: orderItems.unitCents, quantity: orderItems.quantity, nameZh: sql<string | null>`coalesce(${orderItems.nameZh}, ${products.nameZh})` })
      .from(orderItems).leftJoin(products, eq(products.id, orderItems.productId))
      .where(inArray(orderItems.orderId, rows.map(r => r.id))).orderBy(asc(orderItems.id)) : [];
    const sids = [...new Set(rows.map(o => o.tableSessionId).filter((x): x is number => !!x))];
    const sess = sids.length ? await db.select().from(tableSessions).where(inArray(tableSessions.id, sids)) : [];
    res.json(rows.map(o => {
      const t = sess.find(x => x.id === o.tableSessionId);
      return { ...o, publicToken: undefined, personKey: undefined, tableGuests: t?.guests ?? null, tableMode: t?.mode ?? null, items: items.filter(i => i.orderId === o.id) };
    }));
  }));
  // Ordine al tavolo pagato alla cassa: si segna incassato.
  admin.post("/orders/:id/paid", wrap(async (req, res) => {
    const [o] = await db.select().from(orders).where(eq(orders.id, String(req.params.id)));
    if (!o) throw new HttpError(404, "Ordine non trovato");
    if (o.paymentProvider !== "COUNTER") throw new HttpError(409, "Solo gli ordini da pagare alla cassa si segnano a mano.");
    const r = await markPaid(db, o.id, `CASSA-${o.number}`, now());
    res.json({ ok: true, already: !r });
  }));
  admin.get("/tables", wrap(async (_req, res) => { res.json(await listOpenTables(db, now())); }));
  admin.post("/tables/:id/close", wrap(async (req, res) => {
    const r = await closeTableSession(db, Number(req.params.id), now());
    if (!r) throw new HttpError(404, "Tavolo non trovato");
    res.json({ ok: true });
  }));
  admin.post("/orders/:id/status", wrap(async (req, res) => {
    const b = z.object({ status: z.enum(["PREPARING", "READY", "COMPLETED", "CANCELLED"]) }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, "Stato non valido");
    const r = await changeStatus(db, String(req.params.id), b.data.status, now());
    res.json({ ok: true, status: r.order.status, paymentStatus: r.order.paymentStatus, refundNeeded: r.refundNeeded });
  }));

  // ── Menu: categorie e piatti ──
  const nameField = z.string().trim().min(1).max(120);
  const reindex = async (table: typeof categories | typeof products, ids: number[]) => {
    for (const [i, id] of ids.entries()) await db.update(table).set({ position: i }).where(eq(table.id, id));
  };
  async function move<T extends { id: number }>(list: T[], id: number, dir: number) {
    const i = list.findIndex(x => x.id === id); const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return list.map(x => x.id);
    const ids = list.map(x => x.id); [ids[i], ids[j]] = [ids[j], ids[i]]; return ids;
  }
  const moveBody = z.object({ dir: z.union([z.literal(-1), z.literal(1)]) });

  admin.post("/categories", wrap(async (req, res) => {
    const b = z.object({ name: nameField, nameEn: z.string().trim().max(120).nullable().optional(), nameZh: z.string().trim().max(120).nullable().optional() }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, "Inserisci il nome della categoria");
    const all = await db.select().from(categories);
    const base = slugify(b.data.name) || "categoria"; let slug = base; let n = 2;
    while (all.some(c => c.slug === slug)) slug = `${base}-${n++}`;
    const [row] = await db.insert(categories).values({ name: b.data.name, nameEn: b.data.nameEn || null, nameZh: b.data.nameZh || null, slug, position: all.length }).returning();
    res.status(201).json(row);
  }));
  admin.patch("/categories/:id", wrap(async (req, res) => {
    const b = z.object({ name: nameField.optional(), nameEn: z.string().trim().max(120).nullable().optional(), nameZh: z.string().trim().max(120).nullable().optional() }).safeParse(req.body);
    if (!b.success || Object.keys(b.data).length === 0) throw new HttpError(400, "Dati non validi");
    const [row] = await db.update(categories).set(b.data).where(eq(categories.id, Number(req.params.id))).returning();
    if (!row) throw new HttpError(404, "Categoria non trovata");
    res.json(row);
  }));
  admin.post("/categories/:id/move", wrap(async (req, res) => {
    const b = moveBody.safeParse(req.body); if (!b.success) throw new HttpError(400, "Richiesta non valida");
    const list = await db.select().from(categories).orderBy(asc(categories.position), asc(categories.id));
    await reindex(categories, await move(list, Number(req.params.id), b.data.dir));
    res.json({ ok: true });
  }));
  admin.delete("/categories/:id", wrap(async (req, res) => {
    const id = Number(req.params.id);
    await db.transaction(async tx => {
      await tx.delete(products).where(eq(products.categoryId, id)); // lo storico degli ordini ha una copia dei nomi: non cambia
      await tx.delete(categories).where(eq(categories.id, id));
    });
    res.json({ ok: true });
  }));
  admin.delete("/products/:id", wrap(async (req, res) => {
    const [p] = await db.select({ imageUrl: products.imageUrl }).from(products).where(eq(products.id, Number(req.params.id)));
    await db.delete(products).where(eq(products.id, Number(req.params.id)));
    await dropImageIfUnused(db, p?.imageUrl);
    res.json({ ok: true });
  }));
  admin.post("/products/:id/move", wrap(async (req, res) => {
    const b = moveBody.safeParse(req.body); if (!b.success) throw new HttpError(400, "Richiesta non valida");
    const [p] = await db.select().from(products).where(eq(products.id, Number(req.params.id)));
    if (!p) throw new HttpError(404, "Prodotto non trovato");
    const list = await db.select().from(products).where(eq(products.categoryId, p.categoryId)).orderBy(asc(products.position), asc(products.id));
    await reindex(products, await move(list, p.id, b.data.dir));
    res.json({ ok: true });
  }));

  admin.get("/products", wrap(async (_req, res) => {
    const cats = await db.select().from(categories).orderBy(asc(categories.position));
    const prods = await db.select().from(products).orderBy(asc(products.position), asc(products.id));
    res.json({ categories: cats, products: prods });
  }));
  const productPatch = z.object({
    name: z.string().trim().min(1).max(160).optional(), nameEn: z.string().trim().max(160).nullable().optional(),
    nameZh: z.string().trim().max(160).nullable().optional(),
    descriptionEn: z.string().trim().max(400).nullable().optional(), description: z.string().trim().max(400).nullable().optional(),
    priceCents: z.number().int().min(0).max(1_000_000).optional(), available: z.boolean().optional(),
    popular: z.boolean().optional(),
    // Foto del sito (/photos/…, /api/images/…) oppure un indirizzo https esterno.
    imageUrl: z.string().max(500).regex(/^(\/(?!\/)[A-Za-z0-9_\-./]+|https:\/\/\S+)$/).nullable().optional(),
    categoryId: z.number().int().positive().optional(),
    allergens: z.array(z.string().trim().min(1).max(40)).max(14).optional(),
  });
  admin.patch("/products/:id", wrap(async (req, res) => {
    const b = productPatch.safeParse(req.body);
    if (!b.success) throw new HttpError(400, "Dati prodotto non validi");
    const [before] = await db.select({ imageUrl: products.imageUrl }).from(products).where(eq(products.id, Number(req.params.id)));
    const [row] = await db.update(products).set(b.data).where(eq(products.id, Number(req.params.id))).returning();
    if (!row) throw new HttpError(404, "Prodotto non trovato");
    if (b.data.imageUrl !== undefined && before?.imageUrl !== row.imageUrl) await dropImageIfUnused(db, before?.imageUrl);
    res.json(row);
  }));
  admin.post("/products", wrap(async (req, res) => {
    const b = productPatch.extend({ categoryId: z.number().int(), name: z.string().trim().min(1).max(160), priceCents: z.number().int().min(0).max(1_000_000) }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, "Dati prodotto non validi");
    const [cat] = await db.select().from(categories).where(eq(categories.id, b.data.categoryId));
    if (!cat) throw new HttpError(404, "Categoria non trovata");
    const inCat = await db.select({ id: products.id }).from(products).where(eq(products.categoryId, cat.id));
    const [row] = await db.insert(products).values({ ...b.data, position: inCat.length }).returning();
    res.status(201).json(row);
  }));

  // Caricamento di una foto (JPEG, PNG o WebP, al massimo 1,5 MB): ritorna l'indirizzo da salvare sul piatto.
  admin.post("/images", wrap(async (req, res) => {
    const b = z.object({ data: z.string().min(100).max(2_200_000) }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, "Foto non valida");
    const bytes = Buffer.from(b.data.data.replace(/^data:[^,]*,/, ""), "base64");
    if (bytes.length > 1_500_000) throw new HttpError(413, "Foto troppo grande (massimo 1,5 MB).");
    const mime = sniffImage(bytes);
    if (!mime) throw new HttpError(400, "Formato non supportato: usa una foto JPEG, PNG o WebP.");
    const [row] = await db.insert(images).values({ mime, data: bytes }).returning({ id: images.id });
    await sweepUnusedImages(db).catch(() => {});
    res.status(201).json({ url: `/api/images/${row.id}` });
  }));

  admin.get("/settings", wrap(async (_req, res) => { res.json(await getSettings(db)); }));
  admin.put("/settings", wrap(async (req, res) => {
    const b = settingsSchema.safeParse(req.body);
    if (!b.success) throw new HttpError(400, "Impostazioni non valide: " + (b.error.issues[0]?.path.join(".") ?? ""));
    await saveSettings(db, b.data);
    res.json(b.data);
  }));
  app.use("/api/admin", admin);

  app.use("/api", (_req, _res, next) => next(new HttpError(404, "Non trovato")));
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, code: err.code, params: err.params });
    console.error(err);
    res.status(500).json({ error: "Errore interno. Riprova." });
  });
  return app;
}
