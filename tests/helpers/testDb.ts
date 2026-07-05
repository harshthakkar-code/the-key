import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import type { DB } from "../../src/server/db/client";
import * as schema from "../../src/server/db/schema";

const migrationsFolder = fileURLToPath(
  new URL("../../drizzle", import.meta.url),
);

/**
 * Build an ephemeral in-memory PGlite database with the schema applied. Used by
 * tests so they run fast and offline while production uses Neon. Both drivers
 * satisfy the shared `DB` type, so the same repo/query code exercises here.
 */
export async function makeTestDb(): Promise<DB> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  return db as unknown as DB;
}
