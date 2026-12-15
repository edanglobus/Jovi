// The Jobs tab list: the business time zone (date picks follow it), then the filtered job list,
// a page at a time.
import { getMonthInsights, searchJobs } from "@jovi/shared";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ApiFailure, api, isOffline, valueOrThrow } from "../../auth";
import {
  businessToday,
  type JobsListState,
  jobsListState,
  jobsQuery,
  nextJobsCursor,
  type SearchContext,
  type SearchPicks,
} from "../search";

export function useJobsList(businessId: string, picks: SearchPicks, q: string) {
  // Same key as history's Month detail: one read of the business's numbers serves both.
  const numbers = useQuery({
    queryKey: ["monthInsights", businessId, null],
    queryFn: async () => valueOrThrow(await api.call(getMonthInsights, { query: { businessId } })),
  });
  const timeZone = numbers.data?.timeZone;
  const ctx: SearchContext | null = timeZone
    ? { businessId, timeZone, today: businessToday(new Date(), timeZone) }
    : null;

  const list = useInfiniteQuery({
    queryKey: ["jobsSearch", ctx, picks, q],
    enabled: ctx !== null,
    queryFn: async ({ pageParam }) =>
      valueOrThrow(
        await api.call(searchJobs, {
          body: jobsQuery(ctx as SearchContext, picks, q, pageParam),
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextJobsCursor,
  });

  const failed = numbers.error ?? list.error;
  const first = list.data?.pages[0];
  const state: JobsListState = jobsListState({
    isPending: numbers.isPending || list.isPending,
    data: first,
    errorCode: failed instanceof ApiFailure ? failed.code : null,
    offline: isOffline(failed),
  });
  return {
    ctx,
    first,
    items: list.data?.pages.flatMap((page) => page.items) ?? [],
    state,
    list,
    refetch: () => {
      void numbers.refetch();
      void list.refetch();
    },
  };
}
