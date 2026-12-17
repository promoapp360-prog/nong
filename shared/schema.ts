import { pgTable, text, integer, boolean, timestamp, jsonb, serial, uniqueIndex, index, customType } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// Importi sempre in centesimi (interi) per evitare errori di arrotondamento.

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  nameEn: text("name_en"),
  nameZh: text("name_zh"),
  slug: text("slug").notNull().unique(),
  position: integer("position").notNull().default(0),
});

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  categoryId: integer("category_id").notNull().references(() => categories.id),
  name: text("name").notNull(),
  nameEn: text("name_en"),
  nameZh: text("name_zh"), // nome in cinese, solo per il ticket di cucina
  description: text("description"),
  descriptionEn: text("description_en"),
  priceCents: integer("price_cents").notNull(),
  imageUrl: text("image_url"),
  allergens: text("allergens").array().notNull().default(sql`ARRAY[]::text[]`),
  popular: boolean("popular").notNull().default(false), // "Scelto per te"
  available: boolean("available").notNull().default(true),
  position: integer("position").notNull().default(0),
}, t => [index("products_category_idx").on(t.categoryId)]);

export const orders = pgTable("orders", {
  id: text("id").primaryKey(),
  number: serial("number").notNull(),
  publicToken: text("public_token").notNull(),
  idempotencyKey: text("idempotency_key").notNull(),
  channel: text("channel").notNull(), // PICKUP | DELIVERY | DINE_IN (al tavolo)
  tableNumber: text("table_number"),
  status: text("status").notNull().default("AWAITING_PAYMENT"),
  customerName: text("customer_name").notNull(),
  phone: text("phone").notNull(),
  email: text("email"),
  address: text("address"),
  city: text("city"),
  notes: text("notes"),
  scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
  subtotalCents: integer("subtotal_cents").notNull(),
  deliveryFeeCents: integer("delivery_fee_cents").notNull().default(0),
  totalCents: integer("total_cents").notNull(),
  paymentProvider: text("payment_provider").notNull(), // SIMULATED | STRIPE
  paymentStatus: text("payment_status").notNull().default("PENDING"),
  paymentRef: text("payment_ref"),
  paymentUrl: text("payment_url"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("orders_idem_idx").on(t.idempotencyKey),
  index("orders_status_idx").on(t.status, t.createdAt),
  index("orders_sched_idx").on(t.scheduledFor),
]);

export const orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  productId: integer("product_id"),
  nameEn: text("name_en"),
  nameZh: text("name_zh"),
  name: text("name").notNull(),          // copia del nome al momento dell'ordine
  unitCents: integer("unit_cents").notNull(), // copia del prezzo al momento dell'ordine
  quantity: integer("quantity").notNull(),
}, t => [index("order_items_order_idx").on(t.orderId)]);

const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({ dataType: () => "bytea" });

// Foto caricate da Gestione (il disco del server non è persistente: stanno nel database, già ridotte nel browser).
export const images = pgTable("images", {
  id: serial("id").primaryKey(),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export const adminUsers = pgTable("admin_users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Category = typeof categories.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
