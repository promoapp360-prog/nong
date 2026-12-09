import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { createRequire } from "node:module";
import * as schema from "@shared/schema";
import type { Db } from "../server/db";

const require = createRequire(import.meta.url);

/** Database PostgreSQL reale in memoria (PGlite) con lo stesso schema Drizzle usato in produzione. */
export async function makeTestDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  const { generateDrizzleJson, generateMigration } = require("drizzle-kit/api");
  const statements: string[] = await generateMigration(generateDrizzleJson({}), generateDrizzleJson(schema));
  for (const st of statements) await client.exec(st);
  return db as unknown as Db;
}
