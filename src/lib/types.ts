export type Role = "student" | "moderator";

export interface UserSummary {
  id: string;
  name: string;
  role: Role;
}

export interface Course {
  id: string;
  title: string;
}

export interface PostView {
  id: string;
  courseId: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  createdAt: string;
  hasSaved: boolean;
  savesCount: number;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface SaveResult {
  postId: string;
  hasSaved: boolean;
  savesCount: number;
}
