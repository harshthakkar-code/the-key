import { NextResponse } from "next/server";
import { AppError } from "./errors";

/**
 * Run a route handler body, translating thrown `AppError`s into a consistent
 * JSON error envelope with the right status. This is the route-handler
 * equivalent of the old Elysia `.onError` mapper.
 */
export async function runRoute(
  fn: () => Promise<unknown>,
): Promise<NextResponse> {
  try {
    const data = await fn();
    return NextResponse.json(data ?? null);
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(
        { error: { code: err.code, message: err.message } },
        { status: err.status },
      );
    }
    const message =
      err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json(
      { error: { code: "INTERNAL", message } },
      { status: 500 },
    );
  }
}

/** Read the stubbed identity header. */
export function userIdHeader(req: Request): string | undefined {
  return req.headers.get("x-user-id") ?? undefined;
}

/** Collect query params into a plain object for Zod parsing. */
export function queryObject(req: Request): Record<string, string> {
  return Object.fromEntries(new URL(req.url).searchParams);
}
