"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { apiClient } from "@/lib/apiClient";
import { queryKeys } from "@/lib/queryKeys";
import type { Page, PostView } from "@/lib/types";

type FeedData = InfiniteData<Page<PostView>>;

/** Toggle a post's saved state within cached infinite pages. */
function setSavedInPages(
  data: FeedData,
  postId: string,
  next: boolean,
): FeedData {
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((post) => {
        if (post.id !== postId || post.hasSaved === next) return post;
        return {
          ...post,
          hasSaved: next,
          savesCount: Math.max(0, post.savesCount + (next ? 1 : -1)),
        };
      }),
    })),
  };
}

/** Remove a post from cached infinite pages (used when un-saving on the saved view). */
function removeFromPages(data: FeedData, postId: string): FeedData {
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.filter((post) => post.id !== postId),
    })),
  };
}

export function useSavedPosts(userId: string | null) {
  return useInfiniteQuery({
    queryKey: userId ? queryKeys.saved(userId) : ["saved", "anon"],
    queryFn: ({ pageParam }) =>
      apiClient.getSaved(userId as string, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: !!userId,
  });
}

interface ToggleVars {
  postId: string;
  next: boolean;
}

/**
 * Optimistic save toggle. Updates every cached feed for the user immediately so
 * the bookmark button feels instant, removes the post from the saved list when
 * un-saving, and reconciles with the server on settle.
 */
export function useToggleSave(userId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ postId, next }: ToggleVars) =>
      next
        ? apiClient.save(userId as string, postId)
        : apiClient.unsave(userId as string, postId),

    onMutate: async ({ postId, next }: ToggleVars) => {
      if (!userId) return;
      const feedRoot = queryKeys.feedRoot(userId);
      const savedKey = queryKeys.saved(userId);

      await queryClient.cancelQueries({ queryKey: feedRoot });
      await queryClient.cancelQueries({ queryKey: savedKey });

      const prevFeeds = queryClient.getQueriesData<FeedData>({
        queryKey: feedRoot,
      });
      const prevSaved = queryClient.getQueryData<FeedData>(savedKey);

      for (const [key, data] of prevFeeds) {
        if (data) {
          queryClient.setQueryData(key, setSavedInPages(data, postId, next));
        }
      }
      if (prevSaved && !next) {
        queryClient.setQueryData(savedKey, removeFromPages(prevSaved, postId));
      }

      return { prevFeeds, prevSaved };
    },

    onError: (_error, _vars, context) => {
      if (!userId || !context) return;
      for (const [key, data] of context.prevFeeds) {
        queryClient.setQueryData(key, data);
      }
      if (context.prevSaved !== undefined) {
        queryClient.setQueryData(queryKeys.saved(userId), context.prevSaved);
      }
    },

    onSettled: () => {
      if (!userId) return;
      queryClient.invalidateQueries({ queryKey: queryKeys.feedRoot(userId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.saved(userId) });
    },
  });
}
