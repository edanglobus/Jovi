// The Jobs tab list: the business time zone (date picks follow it), then the list the person may ask
// for, a page at a time. Read again each time the tab or the app comes to the front.
import { type BusinessActions, codeOf, getMonthInsights } from "@jovi/shared";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useEffect, useMemo, useRef } from "react";
import { api, isOffline, valueOrThrow } from "../../auth";
import { seesAll } from "../../job-words";
import { useAppActive } from "../../shell";
import { jobsPaging, jobsRead, jobsSearchKey, keepRows, readJobsPage } from "../jobs-read";
import { jobsAsk, type TabFilters } from "../jobs-tab";
import { businessToday, jobsListState, type SearchContext } from "../search";

export function useJobsList(businessId: string, businesses: BusinessActions, filters: TabFilters) {
  // Same key as history's Month detail: one read of the business's numbers serves both.
  const numbers = useQuery({
    queryKey: ["monthInsights", businessId, null],
    queryFn: async () => valueOrThrow(await api.call(getMonthInsights, { query: { businessId } })),
  });
  const timeZone = numbers.data?.timeZone;
  const ctx: SearchContext | null = timeZone
    ? { businessId, timeZone, today: businessToday(new Date(), timeZone) }
    : null;

  const allJobs = seesAll(businesses[businessId] ?? []);
  const hadAnswer = useRef(false);
  const list = useInfiniteQuery({
    queryKey: [...jobsSearchKey, allJobs, ctx, filters],
    enabled: ctx !== null,
    queryFn: ({ pageParam }) =>
      readJobsPage(api, jobsAsk(ctx as SearchContext, businesses, filters, pageParam)),
    ...jobsPaging,
    placeholderData: keepRows([...jobsSearchKey, allJobs, ctx], () => hadAnswer.current),
    // Names leave memory with the filters that showed them, so a refusal leaves no old list behind.
    gcTime: 0,
  });
  hadAnswer.current = list.data !== undefined;
  // Kept rows say 0, which would make their jobs late since 1970.
  const readAt = useRef(0);
  if (list.dataUpdatedAt > 0) readAt.current = list.dataUpdatedAt;

  const refetch = () => {
    void numbers.refetch();
    // Without the time zone there is nothing to ask yet; the list follows by itself.
    if (ctx) void list.refetch();
  };
  const isFocused = useIsFocused();
  const isInFront = useAppActive() && isFocused;
  const wasInFront = useRef(isInFront);
  const again = useRef(refetch);
  again.current = refetch;
  useEffect(() => {
    if (isInFront && !wasInFront.current) again.current();
    wasInFront.current = isInFront;
  }, [isInFront]);

  const read = useMemo(() => jobsRead(list.data?.pages ?? []), [list.data]);
  const failed = numbers.error ?? list.error;
  const state = jobsListState({
    // A query that waits for the time zone is pending too, also when that read failed.
    isPending: numbers.isPending || (ctx !== null && list.isPending),
    data: read.table ?? read.own,
    offline: isOffline(failed),
    errorCode: read.refused ?? codeOf(failed),
  });
  return {
    ctx,
    ...read,
    readAt: new Date(readAt.current),
    /** The rows are of the filters before; the answer for these is still on its way. */
    isHeld: list.isPlaceholderData,
    state,
    list,
    refetch,
  };
}
