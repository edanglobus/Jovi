// Month detail's data: the month's numbers (tiles, time zone) and its job list, a page at a time.
import {
  codeOf,
  getMonthInsights,
  isRefused,
  pagesOrRefused,
  searchJobs,
  unlessRefused,
} from "@jovi/shared";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, isOffline, valueOrThrow } from "../../auth";
import { listStaleTime, orRefuseHeld, refuseAnswers, refuseLists } from "../../shell";
import {
  type HistoryContext,
  type HistoryFilters,
  type HistoryState,
  historyQuery,
  historyState,
  nextHistoryCursor,
} from "../history";

export function useMonthHistory(businessId: string, month: string | null, filters: HistoryFilters) {
  const client = useQueryClient();
  // Every month and filter has its own copy of the names, so one refusal takes them all.
  const refuseJobs = (code: string) => refuseLists(client, ["history", { businessId }], code);
  // With no month the API picks the business's current month; its time zone sets the bounds.
  const numbers = useQuery({
    // Not `monthInsights`: other features read that key with no refusal in it (B743).
    queryKey: ["historyMonth", businessId, month],
    queryFn: () =>
      orRefuseHeld(
        async () =>
          valueOrThrow(
            await api.call(getMonthInsights, {
              query: month === null ? { businessId } : { businessId, month },
            }),
          ),
        (code) =>
          Promise.all([
            refuseAnswers(client, ["historyMonth", businessId], code),
            refuseJobs(code),
          ]),
      ),
    staleTime: listStaleTime,
  });
  const totals = unlessRefused(numbers.data);
  // None while the numbers are refused, so no job is asked until they are back (B731).
  const ctx: HistoryContext | null = totals
    ? { businessId, month: totals.month, timeZone: totals.timeZone }
    : null;
  const list = useInfiniteQuery({
    queryKey: ["history", ctx, filters],
    enabled: ctx !== null,
    staleTime: listStaleTime,
    // A refusal is the answer, so it takes the whole month away (B731).
    queryFn: ({ pageParam }) =>
      orRefuseHeld(
        async () =>
          valueOrThrow(
            await api.call(searchJobs, {
              body: historyQuery(ctx as HistoryContext, filters, pageParam),
            }),
          ),
        refuseJobs,
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextHistoryCursor,
  });

  const read = pagesOrRefused(list.data?.pages);
  const refused = isRefused(numbers.data) ? numbers.data : read;
  const failed = numbers.error ?? list.error;
  const pages = isRefused(read) ? undefined : read;
  const first = pages?.[0];
  const state: HistoryState = historyState({
    isPending: numbers.isPending || list.isPending,
    data: first,
    errorCode: isRefused(refused) ? refused.refused : codeOf(failed),
    offline: isOffline(failed),
  });
  return {
    ctx,
    numbers: totals,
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
