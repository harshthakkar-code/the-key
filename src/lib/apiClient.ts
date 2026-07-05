import type {
  Course,
  Page,
  PostView,
  SaveResult,
  UserSummary,
} from "./types";

// Same-origin: the API lives in this same Next.js app under /api. Override with
// NEXT_PUBLIC_API_URL only if you host the API elsewhere.
const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "/api";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface RequestOptions {
  method?: string;
  userId?: string;
}

async function request<T>(
  path: string,
  { method = "GET", userId }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (userId) headers["x-user-id"] = userId;

  const res = await fetch(`${BASE_URL}${path}`, { method, headers });

  if (!res.ok) {
    let code = "ERROR";
    let message = res.statusText;
    try {
      const body = (await res.json()) as {
        error?: { code?: string; message?: string };
      };
      code = body.error?.code ?? code;
      message = body.error?.message ?? message;
    } catch {
      // non-JSON error body; keep defaults
    }
    throw new ApiError(res.status, code, message);
  }

  return res.json() as Promise<T>;
}

function withCursor(path: string, cursor?: string | null, limit?: number) {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (limit) params.set("limit", String(limit));
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Typed thin wrapper over the forum API. */
export const apiClient = {
  listUsers: () => request<UserSummary[]>("/users"),

  getMe: (userId: string) => request<UserSummary>("/me", { userId }),

  listCourses: (userId: string) =>
    request<Course[]>("/courses", { userId }),

  getFeed: (userId: string, courseId: string, cursor?: string | null) =>
    request<Page<PostView>>(
      withCursor(`/courses/${courseId}/posts`, cursor, 10),
      { userId },
    ),

  getSaved: (userId: string, cursor?: string | null) =>
    request<Page<PostView>>(withCursor("/saved", cursor, 10), { userId }),

  save: (userId: string, postId: string) =>
    request<SaveResult>(`/posts/${postId}/save`, { method: "POST", userId }),

  unsave: (userId: string, postId: string) =>
    request<SaveResult>(`/posts/${postId}/save`, {
      method: "DELETE",
      userId,
    }),
};
