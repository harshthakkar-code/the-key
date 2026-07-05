"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/apiClient";
import { queryKeys } from "@/lib/queryKeys";

export function useUsers() {
  return useQuery({
    queryKey: queryKeys.users,
    queryFn: () => apiClient.listUsers(),
    staleTime: Infinity,
  });
}

export function useCourses(userId: string | null) {
  return useQuery({
    queryKey: userId ? queryKeys.courses(userId) : ["courses", "anon"],
    queryFn: () => apiClient.listCourses(userId as string),
    enabled: !!userId,
  });
}

export function useFeed(userId: string | null, courseId: string | null) {
  return useInfiniteQuery({
    queryKey:
      userId && courseId
        ? queryKeys.feed(userId, courseId)
        : ["feed", "anon"],
    queryFn: ({ pageParam }) =>
      apiClient.getFeed(userId as string, courseId as string, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: !!userId && !!courseId,
  });
}
