// Settle-ups list, a page at a time, for every tech or one.
import { isRefused, orRefused, pagesOrRefused } from "@jovi/shared";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { ApiFailure, api, isOffline, valueOrThrow } from "../../auth";
import { listStaleTime, refuseLists } from "../../shell";
import { askSettleUps, nextSettleUpsCursor, settleUpsState } from "../settle-ups";

export function useSettleUps(businessId: string, techId: string | null) {
  const list = useInfiniteQuery({
    queryKey: ["settleUps", businessId, techId],
    // A refusal is the answer, so it takes the rows and the tech chips away (B731).
    queryFn: ({ pageParam }) =>
      orRefused(async () =>
        valueOrThrow(await askSettleUps(api.call, businessId, techId, pageParam)),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextSettleUpsCursor,
    staleTime: listStaleTime,
  });
  const read = pagesOrRefused(list.data?.pages);
  const refusedCode = isRefused(read) ? read.refused : null;
  const client = useQueryClient();
  // Every chip has its own copy of the names, so one refusal takes them all.
  useEffect(() => {
    if (refusedCode) void refuseLists(client, ["settleUps", businessId], refusedCode);
  }, [client, businessId, refusedCode]);
  const pages = isRefused(read) ? undefined : read;
  const items = pages?.flatMap((page) => page.items);
  return {
    first: pages?.[0],
    items: items ?? [],
    state: settleUpsState({
      items: isRefused(read) ? read : items,
      isPending: list.isPending,
      errorCode: list.error instanceof ApiFailure ? list.error.code : null,
      offline: isOffline(list.error),
    }),
    loadMore: () => {
      if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
    },
    loadingMore: list.isFetchingNextPage,
    retry: () => void list.refetch(),
  };
}
