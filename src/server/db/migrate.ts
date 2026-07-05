import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";
import { fileURLToPath } from "node:url";
import * as schema from "./schema";

const migrationsFolder = fileURLToPath(
  new URL("../../../drizzle", import.meta.url),
);

/**
 * Apply the generated SQL migrations to the Neon database referenced by
 * DATABASE_URL. Run locally/manually (bun run db:migrate) before deploying —
 * not during the Vercel build.
 */
async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = drizzle(neon(url), { schema });
  await migrate(db, { migrationsFolder });
  console.log("✓ Migrations applied");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
