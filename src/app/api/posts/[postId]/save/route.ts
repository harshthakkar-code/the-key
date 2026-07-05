import { getDb } from "@/server/db/client";
import { assertCanAccessPost, resolveUser } from "@/server/auth/context";
import { createSavesRepo } from "@/server/db/repo";
import { savePost, unsavePost } from "@/server/domain/savesService";
import { runRoute, userIdHeader } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ postId: string }> };

// Save a post (idempotent).
export async function POST(req: Request, { params }: Ctx) {
  return runRoute(async () => {
    const { postId } = await params;
    const db = getDb();
    const user = await resolveUser(db, userIdHeader(req));
    await assertCanAccessPost(db, user, postId);
    return savePost(createSavesRepo(db), user.id, postId);
  });
}

// Un-save a post (idempotent, soft delete).
export async function DELETE(req: Request, { params }: Ctx) {
  return runRoute(async () => {
    const { postId } = await params;
    const db = getDb();
    const user = await resolveUser(db, userIdHeader(req));
    await assertCanAccessPost(db, user, postId);
    return unsavePost(createSavesRepo(db), user.id, postId);
  });
}
