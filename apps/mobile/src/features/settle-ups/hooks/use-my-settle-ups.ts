// My settle-ups (B317): the caller's own balance, their settle-ups a page at a time and the
// settle-up day, all asked again each time the screen shows.
import { listBalances } from "@jovi/shared";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { ApiFailure, api, isOffline, valueOrThrow } from "../../auth";
import { askMySettleUpDay, askMySettleUps, mySettleUpsState } from "../my-settle-ups";
import { nextSettleUpsCursor } from "../settle-ups";
import { useBusinessName } from "./use-business-name";

export function useMySettleUps(businessId: string, userId: string) {
  const balances = useQuery({
    queryKey: ["myBalances", businessId, userId],
    queryFn: async () =>
      valueOrThrow(await api.call(listBalances, { query: { businessId } })).balances,
  });
  const list = useInfiniteQuery({
    queryKey: ["mySettleUps", businessId, userId],
    queryFn: async ({ pageParam }) =>
      valueOrThrow(await askMySettleUps(api.call, businessId, pageParam)),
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

  const pages = list.data?.pages ?? [];
  const error = balances.error ?? list.error;
  const own = balances.data?.find((row) => row.techId === userId);
  // Newest first, and only the caller's own, like the Past rows.
  const lastClosed = pages.flatMap((page) => page.items).find((item) => item.techId === userId);
  return {
    balances: balances.data ?? [],
    pages,
    timeZone: pages[0]?.timeZone ?? null,
    lastClosedAt: lastClosed?.closedAt ?? null,
    settleUpDay: months.data?.settleUp ?? null,
    businessName,
    state: mySettleUpsState({
      isPending: balances.isPending || list.isPending,
      errorCode: error instanceof ApiFailure ? error.code : error ? "internal_error" : null,
      offline: isOffline(error),
      balanceCents: balances.data ? (own?.balanceCents ?? 0) : undefined,
      settleUpCount: list.data ? pages.flatMap((page) => page.items).length : undefined,
    }),
    loadMore: () => {
      if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
    },
    loadingMore: list.isFetchingNextPage,
    retry,
  };
}
