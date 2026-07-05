import { getDb } from "@/server/db/client";
import { assertCanViewCourse, resolveUser } from "@/server/auth/context";
import { getCourseFeed } from "@/server/db/repo";
import { paginationSchema, parseOrThrow } from "@/server/validation";
import { queryObject, runRoute, userIdHeader } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Paginated course feed, newest first, with hydrated hasSaved / savesCount.
export async function GET(
  req: Request,
  { params }: { params: Promise<{ courseId: string }> },
) {
  return runRoute(async () => {
    const { courseId } = await params;
    const db = getDb();
    const user = await resolveUser(db, userIdHeader(req));
    await assertCanViewCourse(db, user, courseId);
    const { limit, cursor } = parseOrThrow(paginationSchema, queryObject(req));
    return getCourseFeed(db, user.id, courseId, limit, cursor ?? null);
  });
}
