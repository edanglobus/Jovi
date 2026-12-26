// My settle-ups (B317): the caller's own balance, their settle-ups a page at a time and the
// settle-up day, all asked again each time the screen shows. A refused balance or list hides both (B731).
import { isRefused, listBalances, orRefused, pagesOrRefused } from "@jovi/shared";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { ApiFailure, api, isOffline, valueOrThrow } from "../../auth";
import { useBusinessName } from "../../shell";
import { askMySettleUpDay, askMySettleUps, mySettleUpsState } from "../my-settle-ups";
import { nextSettleUpsCursor } from "../settle-ups";

export function useMySettleUps(businessId: string, userId: string) {
  const balances = useQuery({
    queryKey: ["myBalances", businessId, userId],
    queryFn: () =>
      orRefused(
        async () => valueOrThrow(await api.call(listBalances, { query: { businessId } })).balances,
      ),
  });
  const list = useInfiniteQuery({
    queryKey: ["mySettleUps", businessId, userId],
    queryFn: ({ pageParam }) =>
      orRefused(async () => valueOrThrow(await askMySettleUps(api.call, businessId, pageParam))),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextSettleUpsCursor,
  });
  // Same key and answer as History's months, so one read serves both.
  const months = useQuery({
    queryKey: ["historyMonths", businessId],
    queryFn: async () => valueOrThrow(await askMySettleUpDay(api.call, businessId)),
  });
  const businessName = useBusinessName(userId, businessId);

  const refetchBalances = balances.refetch;
  const refetchList = list.refetch;
  const refetchMonths = months.refetch;
  const retry = useCallback(() => {
    void refetchBalances();
    void refetchList();
    void refetchMonths();
  }, [refetchBalances, refetchList, refetchMonths]);
  useFocusEffect(retry);

  const read = pagesOrRefused(list.data?.pages);
  const refused = isRefused(balances.data) || isRefused(read);
  const rows = isRefused(balances.data) ? undefined : balances.data;
  const pages = isRefused(read) ? undefined : read;
  const items = pages?.flatMap((page) => page.items);
  const error = balances.error ?? list.error;
  const own = rows?.find((row) => row.techId === userId);
  // Newest first, and only the caller's own, like the Past rows.
  const lastClosed = items?.find((item) => item.techId === userId);
  return {
    balances: rows ?? [],
    pages: pages ?? [],
    timeZone: pages?.[0]?.timeZone ?? null,
    lastClosedAt: lastClosed?.closedAt ?? null,
    settleUpDay: months.data?.settleUp ?? null,
    businessName,
    state: mySettleUpsState({
      refused,
      isPending: balances.isPending || list.isPending,
      errorCode: error instanceof ApiFailure ? error.code : error ? "internal_error" : null,
      offline: isOffline(error),
      balanceCents: rows ? (own?.balanceCents ?? 0) : undefined,
      settleUpCount: items?.length,
    }),
    loadMore: () => {
      if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
    },
    loadingMore: list.isFetchingNextPage,
    retry,
  };
}
