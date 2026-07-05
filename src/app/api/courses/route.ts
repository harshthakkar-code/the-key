import { asc, eq } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { resolveUser } from "@/server/auth/context";
import { courses, enrollments } from "@/server/db/schema";
import { runRoute, userIdHeader } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Courses the current user can access (enrolled for students, all for mods).
export async function GET(req: Request) {
  return runRoute(async () => {
    const db = getDb();
    const user = await resolveUser(db, userIdHeader(req));
    if (user.role === "moderator") {
      return db
        .select({ id: courses.id, title: courses.title })
        .from(courses)
        .orderBy(asc(courses.title));
    }
    return db
      .select({ id: courses.id, title: courses.title })
      .from(courses)
      .innerJoin(enrollments, eq(enrollments.courseId, courses.id))
      .where(eq(enrollments.userId, user.id))
      .orderBy(asc(courses.title));
  });
}
