// The person's notification center, a page at a time across businesses (F17, B74). Read again
// each time the inbox shows; a tap marks a row read and reloads the list.
import {
  type BusinessActions,
  businessesToAsk,
  type ClientListedNotification,
  isRefused,
  jobsWithoutTech,
  listNotifications,
  noTechAsk,
  orRefused,
  readNotification,
  searchJobsTable,
} from "@jovi/shared";
import { useInfiniteQuery, useQueries, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { inboxState, nextCursor } from "../inbox";

const KEY = ["notifications"] as const;
const NO_TECH = [...KEY, "noTech"] as const;

/** Jobs of these notices that nobody has now. A read that fails only leaves the notices under their day. */
export function useJobsWithoutTech(
  list: readonly ClientListedNotification[],
  businesses: BusinessActions,
): string[] {
  return useQueries({
    queries: businessesToAsk(list, businesses).map((businessId) => ({
      queryKey: [...NO_TECH, businessId],
      queryFn: async () =>
        jobsWithoutTech(
          valueOrThrow(await api.call(searchJobsTable, { body: noTechAsk(businessId) })),
        ),
      staleTime: 0,
    })),
    combine: (reads) => reads.flatMap(({ data }) => data ?? []),
  });
}

export function useNotifications() {
  const client = useQueryClient();
  const query = useInfiniteQuery({
    queryKey: KEY,
    queryFn: ({ pageParam }) =>
      orRefused(async () =>
        valueOrThrow(
          await api.call(listNotifications, {
            query: pageParam === undefined ? {} : { cursor: pageParam },
          }),
        ),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => (isRefused(page) ? null : nextCursor(page)),
  });
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      void refetch();
      // Back from giving a job: it has a tech now.
      void client.invalidateQueries({ queryKey: NO_TECH });
    }, [refetch, client]),
  );
  const pages = query.data?.pages ?? [];
  // One refused page takes every row away (B584).
  const refusal = pages.find(isRefused);
  const list: ClientListedNotification[] = refusal
    ? []
    : pages.flatMap((page) => (isRefused(page) ? [] : page.items));
  const errorCode = query.error instanceof ApiFailure ? query.error.code : null;
  const view = inboxState({
    isPending: query.isPending,
    hasData: query.data !== undefined && !refusal,
    count: list.length,
    errorCode: errorCode ?? refusal?.refused ?? null,
  });
  // The API keeps the first read time, so a repeat or a lost answer does no harm.
  const markRead = useCallback(
    async (notificationId: string) => {
      await api.call(readNotification, { params: { notificationId } });
      await client.invalidateQueries({ queryKey: KEY });
    },
    [client],
  );
  const [didFail, setFailed] = useState(false);
  /** What didn't go through still shows as new, and the page says so. */
  const markAllRead = useCallback(
    async (ids: readonly string[]) => {
      setFailed(false);
      const sent = await Promise.allSettled(
        ids.map((notificationId) => api.call(readNotification, { params: { notificationId } })),
      );
      setFailed(sent.some((one) => one.status === "rejected" || !one.value.ok));
      await client.invalidateQueries({ queryKey: KEY });
    },
    [client],
  );
  return { query, list, view, markRead, markAllRead, didMarkFail: didFail };
}
