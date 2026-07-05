/**
 * Pure business logic for the Saved Posts feature.
 *
 * These functions contain the idempotency / reactivation rules and can be
 * unit-tested without a database. They decide *what* should happen to a
 * bookmark record; a repository is responsible for actually persisting it.
 */

/** The subset of a saved_posts row the business rules care about. */
export interface SaveRecord {
  id: string;
  /** NULL => currently saved (active). Non-null => un-saved (soft-deleted). */
  deletedAt: Date | null;
}

export type SaveDecision =
  /** No row exists yet — insert a fresh active bookmark. */
  | { kind: "insert" }
  /** A soft-deleted row exists — reactivate it (clear deletedAt, bump savedAt). */
  | { kind: "reactivate"; id: string }
  /** An active row already exists — saving is idempotent, do nothing. */
  | { kind: "noop" };

export type UnsaveDecision =
  /** An active row exists — soft-delete it. */
  | { kind: "soft-delete"; id: string }
  /** No active row — un-saving is idempotent, do nothing. */
  | { kind: "noop" };

export function isActive(record: SaveRecord | null | undefined): boolean {
  return !!record && record.deletedAt === null;
}

/**
 * Decide how to save. Saving twice is a no-op (not an error, not a
 * double-count); re-saving a previously un-saved record reactivates it rather
 * than creating a duplicate.
 */
export function decideSave(record: SaveRecord | null | undefined): SaveDecision {
  if (!record) return { kind: "insert" };
  if (record.deletedAt === null) return { kind: "noop" };
  return { kind: "reactivate", id: record.id };
}

/**
 * Decide how to un-save. Un-saving something that isn't actively saved is a
 * no-op. Un-saving never deletes the row — it soft-deletes to preserve history.
 */
export function decideUnsave(
  record: SaveRecord | null | undefined,
): UnsaveDecision {
  if (isActive(record)) return { kind: "soft-delete", id: record!.id };
  return { kind: "noop" };
}
