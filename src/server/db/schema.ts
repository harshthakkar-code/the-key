import { relations } from "drizzle-orm";
import {
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const roleEnum = ["student", "moderator"] as const;
export type Role = (typeof roleEnum)[number];

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role", { enum: roleEnum }).notNull().default("student"),
});

export const courses = pgTable("courses", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
});

export const enrollments = pgTable(
  "enrollments",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.userId, t.courseId] }),
  }),
);

export const posts = pgTable(
  "posts",
  {
    id: text("id").primaryKey(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id),
    authorId: text("author_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    // Supports the keyset feed query: WHERE course_id = ? ORDER BY created_at DESC, id DESC
    feedIdx: index("posts_course_created_idx").on(
      t.courseId,
      t.createdAt,
      t.id,
    ),
  }),
);

/**
 * A bookmark relationship between a user and a post.
 *
 * We keep exactly one row per (user, post) pair and toggle `deletedAt` to
 * soft-delete. Un-saving sets `deletedAt`; re-saving reactivates the same row
 * (clears `deletedAt`, bumps `savedAt`). This preserves history (the row and
 * its original `createdAt` survive) while the unique index guarantees we never
 * have duplicate rows for a pair. "Active" (currently saved) means
 * `deletedAt IS NULL`.
 */
export const savedPosts = pgTable(
  "saved_posts",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    postId: text("post_id")
      .notNull()
      .references(() => posts.id),
    // First time this pair was ever saved (never changes).
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Most recent time it was saved / reactivated. Used to order the saved list.
    savedAt: timestamp("saved_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Soft-delete marker. NULL => active/saved. Non-null => un-saved.
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => ({
    userPostUnique: uniqueIndex("saved_posts_user_post_uq").on(
      t.userId,
      t.postId,
    ),
    // Supports the keyset saved-list query and per-post active counts.
    savedListIdx: index("saved_posts_user_saved_idx").on(
      t.userId,
      t.savedAt,
      t.id,
    ),
    postActiveIdx: index("saved_posts_post_idx").on(t.postId),
  }),
);

export const usersRelations = relations(users, ({ many }) => ({
  enrollments: many(enrollments),
  posts: many(posts),
  savedPosts: many(savedPosts),
}));

export const coursesRelations = relations(courses, ({ many }) => ({
  enrollments: many(enrollments),
  posts: many(posts),
}));

export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  user: one(users, {
    fields: [enrollments.userId],
    references: [users.id],
  }),
  course: one(courses, {
    fields: [enrollments.courseId],
    references: [courses.id],
  }),
}));

export const postsRelations = relations(posts, ({ one, many }) => ({
  course: one(courses, {
    fields: [posts.courseId],
    references: [courses.id],
  }),
  author: one(users, {
    fields: [posts.authorId],
    references: [users.id],
  }),
  savedPosts: many(savedPosts),
}));

export const savedPostsRelations = relations(savedPosts, ({ one }) => ({
  user: one(users, {
    fields: [savedPosts.userId],
    references: [users.id],
  }),
  post: one(posts, {
    fields: [savedPosts.postId],
    references: [posts.id],
  }),
}));

export type User = typeof users.$inferSelect;
export type Course = typeof courses.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type SavedPost = typeof savedPosts.$inferSelect;
