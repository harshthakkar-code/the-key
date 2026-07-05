import { getDb } from "@/server/db/client";
import { resolveUser } from "@/server/auth/context";
import { getSavedList } from "@/server/db/repo";
import { paginationSchema, parseOrThrow } from "@/server/validation";
import { queryObject, runRoute, userIdHeader } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The current user's saved list, most-recently-saved first. Derives the user
// from auth and takes no target-user param, so a student can only read their own.
export async function GET(req: Request) {
  return runRoute(async () => {
    const db = getDb();
    const user = await resolveUser(db, userIdHeader(req));
    const { limit, cursor } = parseOrThrow(paginationSchema, queryObject(req));
    return getSavedList(db, user.id, limit, cursor ?? null);
  });
}
