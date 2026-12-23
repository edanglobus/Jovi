// The person's notification center, a page at a time across businesses (F17, B74). Read again
// each time the inbox shows; a tap marks a row read and reloads the list.
import { type ClientListedNotification, listNotifications, readNotification } from "@jovi/shared";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { inboxState, nextCursor } from "../inbox";

const KEY = ["notifications"] as const;

export function useNotifications() {
  const client = useQueryClient();
  const query = useInfiniteQuery({
    queryKey: KEY,
    queryFn: async ({ pageParam }) =>
      valueOrThrow(
        await api.call(listNotifications, {
          query: pageParam === undefined ? {} : { cursor: pageParam },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
  });
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  const list: ClientListedNotification[] = query.data?.pages.flatMap((page) => page.items) ?? [];
  const errorCode = query.error instanceof ApiFailure ? query.error.code : null;
  const view = inboxState({
    isPending: query.isPending,
    hasData: query.data !== undefined,
    count: list.length,
    errorCode,
  });
  // The API keeps the first read time, so a repeat or a lost answer does no harm.
  const markRead = useCallback(
    async (notificationId: string) => {
      await api.call(readNotification, { params: { notificationId } });
      await client.invalidateQueries({ queryKey: KEY });
    },
    [client],
  );
  return { query, list, view, markRead };
}
