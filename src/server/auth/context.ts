import type { DB } from "../db/client";
import {
  courseExists,
  getPostById,
  getUserById,
  isEnrolled,
} from "../db/repo";
import { Forbidden, NotFound, Unauthorized } from "../errors";
import type { Post, Role } from "../db/schema";

/**
 * Authentication is intentionally stubbed: identity comes from the `x-user-id`
 * request header. The role is *not* trusted from the client — it is looked up
 * from the database so a caller cannot elevate themselves to moderator. In a
 * real system this would be a verified session/JWT, but the authorization
 * rules below behave exactly as if it were real.
 */
export interface AuthUser {
  id: string;
  name: string;
  role: Role;
}

export async function resolveUser(
  db: DB,
  userIdHeader: string | undefined,
): Promise<AuthUser> {
  if (!userIdHeader || userIdHeader.trim() === "") {
    throw Unauthorized("Missing x-user-id header");
  }
  const user = await getUserById(db, userIdHeader);
  if (!user) {
    throw Unauthorized("Unknown user");
  }
  return { id: user.id, name: user.name, role: user.role };
}

/**
 * Students may only access courses they're enrolled in; moderators may access
 * any course. A non-existent course is a 404. A real-but-forbidden course is a 403.
 */
export async function assertCanViewCourse(
  db: DB,
  user: AuthUser,
  courseId: string,
): Promise<void> {
  if (!(await courseExists(db, courseId))) {
    throw NotFound("Course not found");
  }
  if (user.role === "moderator") return;
  if (!(await isEnrolled(db, user.id, courseId))) {
    throw Forbidden("You are not enrolled in this course");
  }
}

/**
 * Resolve a post the user is allowed to act on. A missing post is a 404
 * (checked before enrollment so we never leak enrollment info). A student who
 * isn't enrolled in the post's course gets a 403. Moderators may access any post.
 */
export async function assertCanAccessPost(
  db: DB,
  user: AuthUser,
  postId: string,
): Promise<Post> {
  const post = await getPostById(db, postId);
  if (!post) {
    throw NotFound("Post not found");
  }
  if (user.role === "moderator") return post;
  if (!(await isEnrolled(db, user.id, post.courseId))) {
    throw Forbidden("You are not enrolled in this post's course");
  }
  return post;
}
