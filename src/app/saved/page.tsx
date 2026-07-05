"use client";

import { useI18n } from "@/i18n/I18nProvider";
import { useSession } from "@/context/SessionContext";
import { useSavedPosts, useToggleSave } from "@/features/saved/hooks";
import { PostCard } from "@/components/PostCard";
import type { PostView } from "@/lib/types";

export default function SavedPage() {
  const { t } = useI18n();
  const { userId, ready } = useSession();
  const saved = useSavedPosts(userId);
  const toggleSave = useToggleSave(userId);

  const handleToggle = (post: PostView) =>
    toggleSave.mutate({ postId: post.id, next: !post.hasSaved });

  const posts = saved.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <section>
      <div className="page-header">
        <h1>{t("saved.heading")}</h1>
      </div>

      {!ready || saved.isPending ? (
        <p className="state">{t("saved.loading")}</p>
      ) : saved.isError ? (
        <p className="state state--error">{t("saved.error")}</p>
      ) : posts.length === 0 ? (
        <div className="empty">
          <div className="empty__icon" aria-hidden="true">
            ☆
          </div>
          <h2 className="empty__title">{t("saved.empty.title")}</h2>
          <p className="empty__body">{t("saved.empty.body")}</p>
        </div>
      ) : (
        <>
          <div className="list">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onToggleSave={handleToggle}
                disabled={toggleSave.isPending}
              />
            ))}
          </div>
          {saved.hasNextPage ? (
            <button
              type="button"
              className="button load-more"
              onClick={() => saved.fetchNextPage()}
              disabled={saved.isFetchingNextPage}
            >
              {t("loadMore")}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
