import { getDb, type DB } from "./client";
import { courses, enrollments, posts, savedPosts, users } from "./schema";

/**
 * Deterministic seed data: 3 courses, 4 users (3 students + 1 moderator),
 * and several posts spread across courses. Students are only enrolled in a
 * subset of courses so authorization boundaries are exercisable.
 */
export const seedUsers = [
  { id: "user-alice", name: "Alice", role: "student" as const },
  { id: "user-bob", name: "Bob", role: "student" as const },
  { id: "user-carol", name: "Carol", role: "student" as const },
  { id: "user-mod", name: "Morgan (moderator)", role: "moderator" as const },
];

export const seedCourses = [
  { id: "course-cs101", title: "CS101 · Intro to Computer Science" },
  { id: "course-bio201", title: "BIO201 · Molecular Biology" },
  { id: "course-hist110", title: "HIST110 · Modern World History" },
];

export const seedEnrollments = [
  { userId: "user-alice", courseId: "course-cs101" },
  { userId: "user-alice", courseId: "course-hist110" },
  { userId: "user-bob", courseId: "course-bio201" },
  { userId: "user-carol", courseId: "course-cs101" },
  { userId: "user-carol", courseId: "course-bio201" },
];

const base = new Date("2026-01-01T09:00:00.000Z").getTime();
const at = (minutes: number) => new Date(base + minutes * 60_000);

export const seedPosts = [
  {
    id: "post-cs-1",
    courseId: "course-cs101",
    authorId: "user-carol",
    title: "Big-O intuition thread",
    body: "How do you all build intuition for time complexity?",
    createdAt: at(0),
  },
  {
    id: "post-cs-2",
    courseId: "course-cs101",
    authorId: "user-alice",
    title: "Recursion vs iteration",
    body: "When do you prefer one over the other?",
    createdAt: at(30),
  },
  {
    id: "post-cs-3",
    courseId: "course-cs101",
    authorId: "user-carol",
    title: "Favorite data structure?",
    body: "Mine is the humble hash map.",
    createdAt: at(60),
  },
  {
    id: "post-bio-1",
    courseId: "course-bio201",
    authorId: "user-bob",
    title: "Mitosis mnemonic",
    body: "PMAT: Prophase, Metaphase, Anaphase, Telophase.",
    createdAt: at(15),
  },
  {
    id: "post-bio-2",
    courseId: "course-bio201",
    authorId: "user-carol",
    title: "Enzyme kinetics reading",
    body: "Anyone have a good primer on Michaelis-Menten?",
    createdAt: at(45),
  },
  {
    id: "post-hist-1",
    courseId: "course-hist110",
    authorId: "user-alice",
    title: "Primary sources vs textbooks",
    body: "How much do you weigh primary sources in essays?",
    createdAt: at(20),
  },
];

export async function seed(db: DB): Promise<void> {
  // Clear existing data (child tables first to respect FKs).
  await db.delete(savedPosts);
  await db.delete(posts);
  await db.delete(enrollments);
  await db.delete(courses);
  await db.delete(users);

  await db.insert(users).values(seedUsers);
  await db.insert(courses).values(seedCourses);
  await db.insert(enrollments).values(seedEnrollments);
  await db.insert(posts).values(seedPosts);
}

// Run as a CLI (bun run db:seed) but stay a no-op when imported (e.g. tests).
if ((import.meta as unknown as { main?: boolean }).main) {
  await seed(getDb());
  console.log("✓ Seed data inserted");
}
