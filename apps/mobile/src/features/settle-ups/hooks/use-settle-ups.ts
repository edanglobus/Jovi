// Settle-ups list, a page at a time, for every tech or one.
import { isRefused, pagesOrRefused } from "@jovi/shared";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { ApiFailure, api, isOffline, valueOrThrow } from "../../auth";
import { listStaleTime, orRefuseHeld, refuseAnswers, refuseLists } from "../../shell";
import { askSettleUps, nextSettleUpsCursor, settleUpsState } from "../settle-ups";

export function useSettleUps(businessId: string, techId: string | null) {
  const client = useQueryClient();
  const list = useInfiniteQuery({
    queryKey: ["settleUps", businessId, techId],
    // A refusal is the answer, so it takes the rows and the tech chips away (B731).
    queryFn: ({ pageParam }) =>
      orRefuseHeld(
        async () => valueOrThrow(await askSettleUps(api.call, businessId, techId, pageParam)),
        // Every chip and every opened settle-up has its own copy of the names, so one refusal takes them all.
        (code) =>
          Promise.all([
            refuseLists(client, ["settleUps", businessId], code),
            refuseAnswers(client, ["settleUp", businessId], code),
          ]),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextSettleUpsCursor,
    staleTime: listStaleTime,
  });
  const read = pagesOrRefused(list.data?.pages);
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
