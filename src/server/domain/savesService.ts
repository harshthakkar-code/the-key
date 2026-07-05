import { decideSave, decideUnsave, type SaveRecord } from "./saves";

/**
 * Persistence boundary for the save/un-save use cases. Kept intentionally small
 * so it can be implemented by Drizzle in production and by a plain in-memory
 * fake in unit tests.
 */
export interface SavesRepo {
  findByUserAndPost(
    userId: string,
    postId: string,
  ): Promise<SaveRecord | null>;
  insert(userId: string, postId: string, now: Date): Promise<void>;
  reactivate(id: string, now: Date): Promise<void>;
  softDelete(id: string, now: Date): Promise<void>;
  /** Number of users who currently have this post saved (deletedAt IS NULL). */
  countActive(postId: string): Promise<number>;
}

export interface SaveResult {
  postId: string;
  hasSaved: boolean;
  savesCount: number;
}

/** Idempotently save a post for a user, reactivating a soft-deleted row. */
export async function savePost(
  repo: SavesRepo,
  userId: string,
  postId: string,
  now: Date = new Date(),
): Promise<SaveResult> {
  const record = await repo.findByUserAndPost(userId, postId);
  const decision = decideSave(record);
  switch (decision.kind) {
    case "insert":
      await repo.insert(userId, postId, now);
      break;
    case "reactivate":
      await repo.reactivate(decision.id, now);
      break;
    case "noop":
      break;
  }
  return { postId, hasSaved: true, savesCount: await repo.countActive(postId) };
}

/** Idempotently un-save a post for a user via soft delete (history preserved). */
export async function unsavePost(
  repo: SavesRepo,
  userId: string,
  postId: string,
  now: Date = new Date(),
): Promise<SaveResult> {
  const record = await repo.findByUserAndPost(userId, postId);
  const decision = decideUnsave(record);
  if (decision.kind === "soft-delete") {
    await repo.softDelete(decision.id, now);
  }
  return {
    postId,
    hasSaved: false,
    savesCount: await repo.countActive(postId),
  };
}
