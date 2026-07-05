import { and, count, desc, eq, inArray, isNull, lt, or } from "drizzle-orm";
import type { DB } from "./client";
import { courses, enrollments, posts, savedPosts, users } from "./schema";
import type { SaveRecord } from "../domain/saves";
import type { SavesRepo } from "../domain/savesService";

/** Drizzle implementation of the SavesRepo persistence boundary. */
export function createSavesRepo(db: DB): SavesRepo {
  return {
    async findByUserAndPost(userId, postId): Promise<SaveRecord | null> {
      const rows = await db
        .select({ id: savedPosts.id, deletedAt: savedPosts.deletedAt })
        .from(savedPosts)
        .where(
          and(eq(savedPosts.userId, userId), eq(savedPosts.postId, postId)),
        )
        .limit(1);
      return rows[0] ?? null;
    },

    async insert(userId, postId, now) {
      await db.insert(savedPosts).values({
        userId,
        postId,
        createdAt: now,
        savedAt: now,
        deletedAt: null,
      });
    },

    async reactivate(id, now) {
      await db
        .update(savedPosts)
        .set({ deletedAt: null, savedAt: now })
        .where(eq(savedPosts.id, id));
    },

    async softDelete(id, now) {
      await db
        .update(savedPosts)
        .set({ deletedAt: now })
        .where(eq(savedPosts.id, id));
    },

    async countActive(postId) {
      const rows = await db
        .select({ value: count() })
        .from(savedPosts)
        .where(
          and(eq(savedPosts.postId, postId), isNull(savedPosts.deletedAt)),
        );
      return rows[0]?.value ?? 0;
    },
  };
}

// ---------------------------------------------------------------------------
// Read models / queries
// ---------------------------------------------------------------------------

export interface PostView {
  id: string;
  courseId: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  createdAt: string;
  hasSaved: boolean;
  savesCount: number;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Encode/decode an opaque keyset cursor of a timestamp + tiebreaker id. */
export function encodeCursor(ts: Date, id: string): string {
  return Buffer.from(
    JSON.stringify({ t: ts.toISOString(), id }),
    "utf8",
  ).toString("base64url");
}

export function decodeCursor(
  cursor: string,
): { t: Date; id: string } | null {
  try {
    const parsed = JSON.parse(
      Buffer.from(cursor, "base64url").toString("utf8"),
    ) as { t: string; id: string };
    const t = new Date(parsed.t);
    if (Number.isNaN(t.getTime()) || typeof parsed.id !== "string") return null;
    return { t, id: parsed.id };
  } catch {
    return null;
  }
}

export async function getUserById(db: DB, id: string) {
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function courseExists(db: DB, courseId: string) {
  const rows = await db
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.id, courseId))
    .limit(1);
  return rows.length > 0;
}

export async function getPostById(db: DB, postId: string) {
  const rows = await db
    .select()
    .from(posts)
    .where(eq(posts.id, postId))
    .limit(1);
  return rows[0] ?? null;
}

export async function isEnrolled(db: DB, userId: string, courseId: string) {
  const rows = await db
    .select({ userId: enrollments.userId })
    .from(enrollments)
    .where(
      and(
        eq(enrollments.userId, userId),
        eq(enrollments.courseId, courseId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * Hydrate a set of posts with per-user `hasSaved` and global `savesCount`
 * using exactly two aggregate queries (no N+1). Returns a map keyed by postId.
 */
async function hydrateFlags(
  db: DB,
  userId: string,
  postIds: string[],
): Promise<Map<string, { hasSaved: boolean; savesCount: number }>> {
  const result = new Map<string, { hasSaved: boolean; savesCount: number }>();
  if (postIds.length === 0) return result;

  const counts = await db
    .select({
      postId: savedPosts.postId,
      value: count(),
    })
    .from(savedPosts)
    .where(
      and(inArray(savedPosts.postId, postIds), isNull(savedPosts.deletedAt)),
    )
    .groupBy(savedPosts.postId);

  const mine = await db
    .select({ postId: savedPosts.postId })
    .from(savedPosts)
    .where(
      and(
        eq(savedPosts.userId, userId),
        inArray(savedPosts.postId, postIds),
        isNull(savedPosts.deletedAt),
      ),
    );

  const savedSet = new Set(mine.map((r) => r.postId));
  for (const id of postIds) {
    result.set(id, { hasSaved: savedSet.has(id), savesCount: 0 });
  }
  for (const c of counts) {
    const entry = result.get(c.postId);
    if (entry) entry.savesCount = c.value;
  }
  return result;
}

/** Paginated course feed, newest first, hydrated for the given user. */
export async function getCourseFeed(
  db: DB,
  userId: string,
  courseId: string,
  limit: number,
  cursor: string | null,
): Promise<Page<PostView>> {
  const decoded = cursor ? decodeCursor(cursor) : null;

  const keyset = decoded
    ? or(
        lt(posts.createdAt, decoded.t),
        and(eq(posts.createdAt, decoded.t), lt(posts.id, decoded.id)),
      )
    : undefined;

  const rows = await db
    .select({
      id: posts.id,
      courseId: posts.courseId,
      authorId: posts.authorId,
      authorName: users.name,
      title: posts.title,
      body: posts.body,
      createdAt: posts.createdAt,
    })
    .from(posts)
    .innerJoin(users, eq(posts.authorId, users.id))
    .where(and(eq(posts.courseId, courseId), keyset))
    .orderBy(desc(posts.createdAt), desc(posts.id))
    .limit(limit + 1);

  return assemblePage(db, userId, rows, limit, (r) => r.createdAt);
}

/** Paginated saved list for the user, most-recently-saved first, hydrated. */
export async function getSavedList(
  db: DB,
  userId: string,
  limit: number,
  cursor: string | null,
): Promise<Page<PostView>> {
  const decoded = cursor ? decodeCursor(cursor) : null;

  const keyset = decoded
    ? or(
        lt(savedPosts.savedAt, decoded.t),
        and(
          eq(savedPosts.savedAt, decoded.t),
          lt(savedPosts.id, decoded.id),
        ),
      )
    : undefined;

  const rows = await db
    .select({
      id: posts.id,
      courseId: posts.courseId,
      authorId: posts.authorId,
      authorName: users.name,
      title: posts.title,
      body: posts.body,
      createdAt: posts.createdAt,
      savedAt: savedPosts.savedAt,
      savedRowId: savedPosts.id,
    })
    .from(savedPosts)
    .innerJoin(posts, eq(savedPosts.postId, posts.id))
    .innerJoin(users, eq(posts.authorId, users.id))
    .where(and(eq(savedPosts.userId, userId), isNull(savedPosts.deletedAt), keyset))
    .orderBy(desc(savedPosts.savedAt), desc(savedPosts.id))
    .limit(limit + 1);

  // The saved list paginates on (savedAt, savedRowId), so build the cursor from those.
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const flags = await hydrateFlags(
    db,
    userId,
    pageRows.map((r) => r.id),
  );

  const items: PostView[] = pageRows.map((r) => ({
    id: r.id,
    courseId: r.courseId,
    authorId: r.authorId,
    authorName: r.authorName,
    title: r.title,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    hasSaved: flags.get(r.id)?.hasSaved ?? true,
    savesCount: flags.get(r.id)?.savesCount ?? 0,
  }));

  const last = pageRows[pageRows.length - 1];
  const nextCursor =
    hasMore && last ? encodeCursor(last.savedAt, last.savedRowId) : null;

  return { items, nextCursor };
}

/** Shared page assembly + hydration for feed-style rows keyed on a timestamp. */
async function assemblePage<
  R extends {
    id: string;
    courseId: string;
    authorId: string;
    authorName: string;
    title: string;
    body: string;
    createdAt: Date;
  },
>(
  db: DB,
  userId: string,
  rows: R[],
  limit: number,
  cursorTs: (r: R) => Date,
): Promise<Page<PostView>> {
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const flags = await hydrateFlags(
    db,
    userId,
    pageRows.map((r) => r.id),
  );

  const items: PostView[] = pageRows.map((r) => ({
    id: r.id,
    courseId: r.courseId,
    authorId: r.authorId,
    authorName: r.authorName,
    title: r.title,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    hasSaved: flags.get(r.id)?.hasSaved ?? false,
    savesCount: flags.get(r.id)?.savesCount ?? 0,
  }));

  const last = pageRows[pageRows.length - 1];
  const nextCursor =
    hasMore && last ? encodeCursor(cursorTs(last), last.id) : null;

  return { items, nextCursor };
}
