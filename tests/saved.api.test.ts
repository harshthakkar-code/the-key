import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setDbForTests } from "../src/server/db/client";
import { seed } from "../src/server/db/seed";
import { makeTestDb } from "./helpers/testDb";

// Route handlers under test (the same functions Next invokes in production).
import { GET as getFeed } from "../src/app/api/courses/[courseId]/posts/route";
import { GET as getSaved } from "../src/app/api/saved/route";
import {
  DELETE as unsaveRoute,
  POST as saveRoute,
} from "../src/app/api/posts/[postId]/save/route";

interface Res {
  status: number;
  body: any;
}

function makeReq(userId: string | undefined, url: string): Request {
  const headers: Record<string, string> = {};
  if (userId) headers["x-user-id"] = userId;
  return new Request(url, { headers });
}

async function toRes(res: Response): Promise<Res> {
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function feed(userId: string | undefined, courseId: string): Promise<Res> {
  const res = await getFeed(
    makeReq(userId, `http://localhost/api/courses/${courseId}/posts`),
    { params: Promise.resolve({ courseId }) },
  );
  return toRes(res);
}

async function saved(userId: string | undefined): Promise<Res> {
  return toRes(await getSaved(makeReq(userId, "http://localhost/api/saved")));
}

async function save(userId: string | undefined, postId: string): Promise<Res> {
  const res = await saveRoute(makeReq(userId, "http://localhost/api/save"), {
    params: Promise.resolve({ postId }),
  });
  return toRes(res);
}

async function unsave(userId: string | undefined, postId: string): Promise<Res> {
  const res = await unsaveRoute(makeReq(userId, "http://localhost/api/save"), {
    params: Promise.resolve({ postId }),
  });
  return toRes(res);
}

beforeEach(async () => {
  const db = await makeTestDb(); // ephemeral in-memory PGlite
  await seed(db);
  setDbForTests(db);
});

afterEach(() => {
  setDbForTests(null);
});

describe("authentication", () => {
  it("returns 401 when the x-user-id header is missing", async () => {
    const res = await saved(undefined);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("returns 401 for an unknown user", async () => {
    const res = await saved("user-ghost");
    expect(res.status).toBe(401);
  });
});

describe("course feed authorization", () => {
  it("returns the feed newest-first for an enrolled student", async () => {
    const res = await feed("user-alice", "course-cs101");
    expect(res.status).toBe(200);
    const ids = res.body.items.map((p: any) => p.id);
    expect(ids).toEqual(["post-cs-3", "post-cs-2", "post-cs-1"]);
    for (const p of res.body.items) {
      expect(p.hasSaved).toBe(false);
      expect(p.savesCount).toBe(0);
    }
  });

  it("returns 403 for a student not enrolled in the course", async () => {
    const res = await feed("user-alice", "course-bio201");
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  it("returns 404 for a course that does not exist", async () => {
    const res = await feed("user-alice", "course-nope");
    expect(res.status).toBe(404);
  });

  it("lets a moderator view any course", async () => {
    const res = await feed("user-mod", "course-bio201");
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
  });
});

describe("save / un-save", () => {
  it("returns 404 when saving a non-existent post", async () => {
    const res = await save("user-alice", "post-missing");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("returns 403 when saving a post in a course you're not enrolled in", async () => {
    // Bob is only in bio201, not cs101.
    const res = await save("user-bob", "post-cs-1");
    expect(res.status).toBe(403);
  });

  it("saves a post, is idempotent, and reflects the flags", async () => {
    const first = await save("user-alice", "post-cs-1");
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ hasSaved: true, savesCount: 1 });

    // Saving again is a no-op, not a double-count.
    const second = await save("user-alice", "post-cs-1");
    expect(second.body.savesCount).toBe(1);

    // Feed reflects hasSaved + savesCount.
    const list = await feed("user-alice", "course-cs101");
    const post = list.body.items.find((p: any) => p.id === "post-cs-1");
    expect(post.hasSaved).toBe(true);
    expect(post.savesCount).toBe(1);
  });

  it("un-saves via soft delete and re-saving reactivates without duplicating", async () => {
    await save("user-alice", "post-cs-1");
    const unsaved = await unsave("user-alice", "post-cs-1");
    expect(unsaved.body).toMatchObject({ hasSaved: false, savesCount: 0 });

    const afterUnsave = await saved("user-alice");
    expect(afterUnsave.body.items).toHaveLength(0);

    // Re-save then confirm the saved list has exactly one entry (no duplicate).
    const resaved = await save("user-alice", "post-cs-1");
    expect(resaved.body.savesCount).toBe(1);
    const again = await saved("user-alice");
    expect(again.body.items).toHaveLength(1);
    expect(again.body.items[0].id).toBe("post-cs-1");
  });

  it("counts saves across multiple users", async () => {
    await save("user-alice", "post-cs-1");
    await save("user-carol", "post-cs-1");

    const list = await feed("user-alice", "course-cs101");
    const post = list.body.items.find((p: any) => p.id === "post-cs-1");
    expect(post.savesCount).toBe(2);
    expect(post.hasSaved).toBe(true);
  });
});

describe("saved list ownership", () => {
  it("only returns the requesting user's own saved posts", async () => {
    await save("user-alice", "post-cs-1");

    const aliceSaved = await saved("user-alice");
    expect(aliceSaved.body.items.map((p: any) => p.id)).toEqual(["post-cs-1"]);

    // Carol has saved nothing; she must not see Alice's saves.
    const carolSaved = await saved("user-carol");
    expect(carolSaved.body.items).toHaveLength(0);
  });

  it("orders the saved list most-recently-saved first", async () => {
    await save("user-carol", "post-cs-1");
    await save("user-carol", "post-cs-3");
    await save("user-carol", "post-cs-2");

    const list = await saved("user-carol");
    expect(list.body.items.map((p: any) => p.id)).toEqual([
      "post-cs-2",
      "post-cs-3",
      "post-cs-1",
    ]);
  });
});
