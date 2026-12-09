import bcrypt from "bcryptjs";
import { createPgDb } from "../server/db";
import { backfillEnglish, seedMenu, setAdminPassword } from "../server/services";

const { ADMIN_PASSWORD } = process.env;
if (!ADMIN_PASSWORD) throw new Error("Imposta ADMIN_PASSWORD nei Secrets prima del seed.");
if (ADMIN_PASSWORD.length < 12) throw new Error("ADMIN_PASSWORD deve avere almeno 12 caratteri.");

const { db, pool } = createPgDb();
const seeded = await seedMenu(db);
await backfillEnglish(db);
await setAdminPassword(db, await bcrypt.hash(ADMIN_PASSWORD, 10));
console.log(seeded ? "Menu inserito." : "Menu già presente: non modificato.", "Password di gestione impostata.");
await pool.end();
