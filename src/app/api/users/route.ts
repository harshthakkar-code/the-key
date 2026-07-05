import { asc } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { runRoute } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Demo helper: lists non-sensitive identity fields for the auth switcher.
export async function GET() {
  return runRoute(async () => {
    const db = getDb();
    return db
      .select({ id: users.id, name: users.name, role: users.role })
      .from(users)
      .orderBy(asc(users.name));
  });
}
