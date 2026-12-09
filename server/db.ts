import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase } from "drizzle-orm/pg-core";
import pg from "pg";
import * as schema from "@shared/schema";

// Il tipo è volutamente generico: in produzione si usa node-postgres, nei test PGlite.
export type Db = PgDatabase<any, typeof schema>;

export function createPgDb(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL non impostata: attiva PostgreSQL su Replit.");
  const pool = new pg.Pool({ connectionString: url, max: Number(process.env.PGPOOL_MAX) || 10 });
  return { db: drizzle(pool, { schema }) as unknown as Db, pool };
}
