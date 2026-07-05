"use client";

import { useI18n } from "@/i18n/I18nProvider";
import type { PostView } from "@/lib/types";

interface PostCardProps {
  post: PostView;
  onToggleSave: (post: PostView) => void;
  disabled?: boolean;
}

/**
 * Pure presentation: renders a post and a bookmark toggle. It knows nothing
 * about data fetching — it receives a post and reports toggle intent upward.
 */
export function PostCard({ post, onToggleSave, disabled }: PostCardProps) {
  const { t, locale } = useI18n();
  const createdAt = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(post.createdAt));

  return (
    <article className="card">
      <header className="card__header">
        <div>
          <h3 className="card__title">{post.title}</h3>
          <p className="card__meta">
            {t("post.by", { author: post.authorName })} · {createdAt}
          </p>
        </div>
        <button
          type="button"
          className={`bookmark ${post.hasSaved ? "bookmark--active" : ""}`}
          aria-pressed={post.hasSaved}
          disabled={disabled}
          onClick={() => onToggleSave(post)}
        >
          <span aria-hidden="true">{post.hasSaved ? "★" : "☆"}</span>
          {post.hasSaved ? t("post.saved") : t("post.save")}
        </button>
      </header>
      <p className="card__body">{post.body}</p>
      <footer className="card__footer">
        {t("post.savesCount", { count: post.savesCount })}
      </footer>
    </article>
  );
}
