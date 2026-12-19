// Settle-ups list, a page at a time, for every tech or one.
import { useInfiniteQuery } from "@tanstack/react-query";
import { ApiFailure, api, isOffline, valueOrThrow } from "../../auth";
import { askSettleUps, nextSettleUpsCursor, settleUpsState } from "../settle-ups";

export function useSettleUps(businessId: string, techId: string | null) {
  const list = useInfiniteQuery({
    queryKey: ["settleUps", businessId, techId],
    queryFn: async ({ pageParam }) =>
      valueOrThrow(await askSettleUps(api.call, businessId, techId, pageParam)),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextSettleUpsCursor,
  });
  const first = list.data?.pages[0];
  const items = list.data?.pages.flatMap((page) => page.items);
  return {
    first,
    items: items ?? [],
    state: settleUpsState({
      items,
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
