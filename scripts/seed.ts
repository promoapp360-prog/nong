import bcrypt from "bcryptjs";
import { createPgDb } from "../server/db";
import { ensureAdmin, seedMenu } from "../server/services";

const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error("Imposta ADMIN_EMAIL e ADMIN_PASSWORD nei Secrets prima del seed.");
if (ADMIN_PASSWORD.length < 10) throw new Error("ADMIN_PASSWORD deve avere almeno 10 caratteri.");

const { db, pool } = createPgDb();
const seeded = await seedMenu(db);
await ensureAdmin(db, ADMIN_EMAIL, await bcrypt.hash(ADMIN_PASSWORD, 10));
console.log(seeded ? "Menu inserito." : "Menu già presente: non modificato.", "Admin aggiornato:", ADMIN_EMAIL.toLowerCase());
await pool.end();
