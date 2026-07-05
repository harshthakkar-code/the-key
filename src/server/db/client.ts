import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import type { PgDatabase } from "drizzle-orm/pg-core";
import * as schema from "./schema";

/**
 * Shared database type. We widen to Drizzle's `PgDatabase` base so the same
 * query helpers work with both the production Neon HTTP driver and the
 * in-memory PGlite driver used by tests. All queries use the core query builder
 * (`select`/`insert`/`update`/`delete`), which is identical across drivers.
 */
export type DB = PgDatabase<any, typeof schema, any>;

let override: DB | null = null;
let singleton: DB | null = null;

/**
 * Create a Neon-backed Drizzle database from `DATABASE_URL`. Neon's HTTP driver
 * is stateless, which suits Vercel's serverless functions (no pooled
 * connection to manage per invocation).
 */
function createNeonDb(): DB {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Add it to .env.local (local) or the Vercel project environment.",
    );
  }
  const sql = neon(url);
  return drizzle(sql, { schema });
}

/**
 * Get the active database. Route handlers call this per request. Tests can
 * inject an in-memory PGlite database via `setDbForTests`.
 */
export function getDb(): DB {
  if (override) return override;
  if (!singleton) singleton = createNeonDb();
  return singleton;
}

/** Test seam: point `getDb()` at an in-memory database (see tests/helpers). */
export function setDbForTests(db: DB | null): void {
  override = db;
}

export { schema };
