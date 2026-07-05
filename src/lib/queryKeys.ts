/**
 * Central query-key factory. All keys are namespaced by the acting user so
 * switching identity in the demo naturally isolates cached data, and mutations
 * can target/invalidate precisely.
 */
export const queryKeys = {
  users: ["users"] as const,
  courses: (userId: string) => ["courses", userId] as const,
  feed: (userId: string, courseId: string) =>
    ["feed", userId, courseId] as const,
  feedRoot: (userId: string) => ["feed", userId] as const,
  saved: (userId: string) => ["saved", userId] as const,
};
