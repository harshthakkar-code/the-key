import { getDb } from "@/server/db/client";
import { resolveUser } from "@/server/auth/context";
import { runRoute, userIdHeader } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return runRoute(() => resolveUser(getDb(), userIdHeader(req)));
}
