// Month detail's data: the month's numbers (tiles, time zone) and its job list, a page at a time.
import {
  codeOf,
  getMonthInsights,
  isGoneCode,
  isRefused,
  orRefused,
  pagesOrRefused,
  searchJobs,
} from "@jovi/shared";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api, isOffline, valueOrThrow } from "../../auth";
import { listStaleTime, refuseLists } from "../../shell";
import {
  type HistoryContext,
  type HistoryFilters,
  type HistoryState,
  historyQuery,
  historyState,
  nextHistoryCursor,
} from "../history";

export function useMonthHistory(businessId: string, month: string | null, filters: HistoryFilters) {
  // With no month the API picks the business's current month; its time zone sets the bounds.
  const numbers = useQuery({
    queryKey: ["monthInsights", businessId, month],
    queryFn: async () =>
      valueOrThrow(
        await api.call(getMonthInsights, {
          query: month === null ? { businessId } : { businessId, month },
        }),
      ),
  });
  const ctx: HistoryContext | null = numbers.data
    ? { businessId, month: numbers.data.month, timeZone: numbers.data.timeZone }
    : null;
  // Other features read this key too, so its refusal stays an error, which the next failed read
  // replaces. So it empties the held job lists below, and none is asked until the numbers are back (B731).
  const numbersCode = codeOf(numbers.error);
  const refusedCode = isGoneCode(numbersCode) ? numbersCode : null;
  const list = useInfiniteQuery({
    queryKey: ["history", ctx, filters],
    enabled: ctx !== null && refusedCode === null,
    staleTime: listStaleTime,
    // A refusal is the answer, so it takes the whole month away (B731).
    queryFn: ({ pageParam }) =>
      orRefused(async () =>
        valueOrThrow(
          await api.call(searchJobs, {
            body: historyQuery(ctx as HistoryContext, filters, pageParam),
          }),
        ),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextHistoryCursor,
  });

  const read = pagesOrRefused(list.data?.pages);
  // Every month and filter has its own copy of the names, so one refusal, of the numbers or a list, takes them all.
  const goneCode = refusedCode ?? (isRefused(read) ? read.refused : null);
  const client = useQueryClient();
  useEffect(() => {
    if (goneCode) void refuseLists(client, ["history", { businessId }], goneCode);
  }, [client, businessId, goneCode]);

  const failed = numbers.error ?? list.error;
  const pages = isRefused(read) ? undefined : read;
  const first = pages?.[0];
  const state: HistoryState = historyState({
    isPending: numbers.isPending || list.isPending,
    data: first,
    errorCode: isRefused(read) ? read.refused : codeOf(failed),
    offline: isOffline(failed),
  });
  return {
    ctx,
    numbers: numbers.data,
    first,
    items: pages?.flatMap((page) => page.items) ?? [],
    state,
    list,
    retry: () => {
      void numbers.refetch();
      void list.refetch();
    },
  };
}
