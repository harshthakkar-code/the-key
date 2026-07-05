import { describe, expect, it } from "vitest";
import {
  decideSave,
  decideUnsave,
  isActive,
  type SaveRecord,
} from "../src/server/domain/saves";
import {
  savePost,
  unsavePost,
  type SavesRepo,
} from "../src/server/domain/savesService";

/**
 * A minimal in-memory implementation of the persistence boundary. This lets us
 * test the idempotency / reactivation / count rules with zero database.
 */
class InMemoryRepo implements SavesRepo {
  private rows = new Map<
    string,
    { id: string; userId: string; postId: string; deletedAt: Date | null }
  >();
  private seq = 0;

  private key(userId: string, postId: string) {
    return `${userId}::${postId}`;
  }

  get allRows() {
    return [...this.rows.values()];
  }

  async findByUserAndPost(userId: string, postId: string) {
    const row = this.rows.get(this.key(userId, postId));
    return row ? { id: row.id, deletedAt: row.deletedAt } : null;
  }

  async insert(userId: string, postId: string) {
    const id = `row-${++this.seq}`;
    this.rows.set(this.key(userId, postId), {
      id,
      userId,
      postId,
      deletedAt: null,
    });
  }

  async reactivate(id: string) {
    const row = this.allRows.find((r) => r.id === id);
    if (row) row.deletedAt = null;
  }

  async softDelete(id: string, now: Date) {
    const row = this.allRows.find((r) => r.id === id);
    if (row) row.deletedAt = now;
  }

  async countActive(postId: string) {
    return this.allRows.filter((r) => r.postId === postId && r.deletedAt === null)
      .length;
  }
}

describe("decideSave", () => {
  it("inserts when no record exists", () => {
    expect(decideSave(null)).toEqual({ kind: "insert" });
  });

  it("is a no-op when an active record exists", () => {
    const record: SaveRecord = { id: "a", deletedAt: null };
    expect(decideSave(record)).toEqual({ kind: "noop" });
  });

  it("reactivates a soft-deleted record", () => {
    const record: SaveRecord = { id: "a", deletedAt: new Date() };
    expect(decideSave(record)).toEqual({ kind: "reactivate", id: "a" });
  });
});

describe("decideUnsave", () => {
  it("is a no-op when no record exists", () => {
    expect(decideUnsave(null)).toEqual({ kind: "noop" });
  });

  it("soft-deletes an active record", () => {
    const record: SaveRecord = { id: "a", deletedAt: null };
    expect(decideUnsave(record)).toEqual({ kind: "soft-delete", id: "a" });
  });

  it("is a no-op when already soft-deleted", () => {
    const record: SaveRecord = { id: "a", deletedAt: new Date() };
    expect(decideUnsave(record)).toEqual({ kind: "noop" });
  });
});

describe("isActive", () => {
  it("treats a null deletedAt as active", () => {
    expect(isActive({ id: "a", deletedAt: null })).toBe(true);
  });
  it("treats a set deletedAt as inactive", () => {
    expect(isActive({ id: "a", deletedAt: new Date() })).toBe(false);
  });
  it("treats a missing record as inactive", () => {
    expect(isActive(null)).toBe(false);
  });
});

describe("savePost / unsavePost service (in-memory)", () => {
  it("saving is idempotent and never double-counts", async () => {
    const repo = new InMemoryRepo();
    const first = await savePost(repo, "user-a", "post-1");
    expect(first).toEqual({ postId: "post-1", hasSaved: true, savesCount: 1 });

    const second = await savePost(repo, "user-a", "post-1");
    expect(second.savesCount).toBe(1);
    expect(repo.allRows).toHaveLength(1);
  });

  it("un-saving soft-deletes and preserves the record", async () => {
    const repo = new InMemoryRepo();
    await savePost(repo, "user-a", "post-1");
    const result = await unsavePost(repo, "user-a", "post-1");

    expect(result).toEqual({
      postId: "post-1",
      hasSaved: false,
      savesCount: 0,
    });
    // Row still exists (history preserved), just soft-deleted.
    expect(repo.allRows).toHaveLength(1);
    expect(repo.allRows[0]?.deletedAt).not.toBeNull();
  });

  it("re-saving reactivates the existing row instead of duplicating", async () => {
    const repo = new InMemoryRepo();
    await savePost(repo, "user-a", "post-1");
    const originalId = repo.allRows[0]?.id;

    await unsavePost(repo, "user-a", "post-1");
    const resaved = await savePost(repo, "user-a", "post-1");

    expect(resaved.savesCount).toBe(1);
    expect(repo.allRows).toHaveLength(1);
    expect(repo.allRows[0]?.id).toBe(originalId);
    expect(repo.allRows[0]?.deletedAt).toBeNull();
  });

  it("un-saving something not saved is a no-op", async () => {
    const repo = new InMemoryRepo();
    const result = await unsavePost(repo, "user-a", "post-1");
    expect(result.hasSaved).toBe(false);
    expect(result.savesCount).toBe(0);
    expect(repo.allRows).toHaveLength(0);
  });

  it("counts active saves per post across multiple users", async () => {
    const repo = new InMemoryRepo();
    await savePost(repo, "user-a", "post-1");
    await savePost(repo, "user-b", "post-1");
    const third = await savePost(repo, "user-c", "post-1");
    expect(third.savesCount).toBe(3);

    await unsavePost(repo, "user-b", "post-1");
    const afterUnsave = await savePost(repo, "user-a", "post-1"); // idempotent
    expect(afterUnsave.savesCount).toBe(2);
  });
});
