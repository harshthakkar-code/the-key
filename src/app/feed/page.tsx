"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { useSession } from "@/context/SessionContext";
import { useCourses, useFeed } from "@/features/feed/hooks";
import { useToggleSave } from "@/features/saved/hooks";
import { PostCard } from "@/components/PostCard";
import type { PostView } from "@/lib/types";

export default function FeedPage() {
  const { t } = useI18n();
  const { userId, ready } = useSession();
  const { data: courses } = useCourses(userId);
  const [courseId, setCourseId] = useState<string | null>(null);

  // Default to the first accessible course; reset if the user switches identity.
  useEffect(() => {
    if (!courses || courses.length === 0) {
      setCourseId(null);
      return;
    }
    setCourseId((current) =>
      current && courses.some((c) => c.id === current)
        ? current
        : courses[0]!.id,
    );
  }, [courses]);

  const feed = useFeed(userId, courseId);
  const toggleSave = useToggleSave(userId);

  const handleToggle = (post: PostView) =>
    toggleSave.mutate({ postId: post.id, next: !post.hasSaved });

  const posts = feed.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <section>
      <div className="page-header">
        <h1>{t("feed.heading")}</h1>
        {courses && courses.length > 0 ? (
          <label className="picker">
            {t("feed.coursePicker")}
            <select
              value={courseId ?? ""}
              onChange={(e) => setCourseId(e.target.value)}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {!ready || feed.isPending ? (
        <p className="state">{t("feed.loading")}</p>
      ) : feed.isError ? (
        <p className="state state--error">{t("feed.error")}</p>
      ) : courses && courses.length === 0 ? (
        <p className="state">{t("feed.noCourses")}</p>
      ) : posts.length === 0 ? (
        <p className="state">{t("feed.empty")}</p>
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
          {feed.hasNextPage ? (
            <button
              type="button"
              className="button load-more"
              onClick={() => feed.fetchNextPage()}
              disabled={feed.isFetchingNextPage}
            >
              {t("loadMore")}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
