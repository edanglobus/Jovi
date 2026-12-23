// The Jobs table's reads (B345): one ask per change of the filters, then older jobs by cursor under
// the rows. Past Last 7 days, older jobs are the same list without the start of its date filter.
import { codeOf, type JobsTablePage, type JobsTableSearch } from "@jovi/shared";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { type JobsDrill, type useBusinessDay, useOnline } from "../../ui";
import { readJobs } from "../api";
import {
  type DateFilter,
  JOBS_PAGE_SIZE,
  type JobFilters,
  type JobsPageState,
  jobsState,
  olderLimit,
  searchBody,
} from "../jobs";
import { onePage } from "../table";

type Ask = {
  /** Null: no business to show, nothing is asked. */
  businessId: string | null;
  day: ReturnType<typeof useBusinessDay>;
  filters: JobFilters;
  q: string | undefined;
  drill: JobsDrill | null;
  /** Rows of page one after `onPastDate`; null asks a usual page. */
  firstLimit: number | null;
  /** Older jobs past Last 7 days: drop the filter's start and ask page one with this many rows. */
  onPastDate: (limit: number) => void;
};

export interface JobsPages {
  page: JobsTablePage | undefined;
  /** When `page` was last read. */
  readAt: number;
  /** The date filter `page` was asked with: not yet the new one while its answer is awaited. */
  shownDate: DateFilter | null;
  state: JobsPageState;
  /** The business has no job at all, whatever the filters say. */
  noJobsYet: boolean;
  /** Show older jobs; null when there are none. */
  older: { onLoad: () => void; loading: boolean } | null;
  retry: () => void;
}

/** The date filter of the rows on screen: the new one once its own rows are read. */
function useShownDate(
  asked: DateFilter | null,
  query: { data: unknown; isPlaceholderData: boolean },
): DateFilter | null {
  const isRead = query.data !== undefined && !query.isPlaceholderData;
  const [shown, setShown] = useState(asked);
  if (isRead && shown !== asked) setShown(asked);
  return isRead ? asked : shown;
}

export function useJobsPages(ask: Ask): JobsPages {
  const { businessId, day, firstLimit } = ask;
  const online = useOnline();
  const body =
    businessId === null || day.timeZone === null
      ? null
      : searchBody({
          ...ask,
          businessId,
          cursor: undefined,
          now: new Date(),
          timeZone: day.timeZone,
          ...(firstLimit !== null && { limit: firstLimit }),
        });

  const query = useInfiniteQuery({
    queryKey: ["jobs", "search", body],
    queryFn: ({ pageParam }) => {
      const first = body as JobsTableSearch;
      if (pageParam === null) return readJobs(first);
      const { limit: _first, ...rest } = first;
      return readJobs({ ...rest, limit: JOBS_PAGE_SIZE, cursor: pageParam });
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: body !== null,
    staleTime: 0,
    // The held rows stay while the next filter loads, but never another business's rows.
    // Customer addresses leave memory with the page (gcTime 0).
    placeholderData: (previous, previousQuery) =>
      (previousQuery?.queryKey[2] as JobsTableSearch | null | undefined)?.businessId === businessId
        ? previous
        : undefined,
    gcTime: 0,
  });

  // The rows shown when the date filter went: they stay if the longer list can't load.
  const [held, setHeld] = useState<JobsTablePage | undefined>(undefined);
  const read = useMemo(() => onePage(query.data?.pages ?? []), [query.data]);
  const page = read ?? (firstLimit === null ? undefined : held);

  const shownDate = useShownDate(ask.filters.date, query);

  const state: JobsPageState =
    businessId === null
      ? "no_access"
      : jobsState(
          {
            isPending: query.isPending,
            hasData: page !== undefined,
            isEmpty: page?.items.length === 0,
            errorCode: query.error ? (codeOf(query.error) ?? "internal") : null,
            online,
          },
          day.zone,
        );

  const noJobsYet = read?.allJobs === 0;

  const hasMore = page !== undefined && page.nextCursor !== null;
  const pastDate = !hasMore && ask.filters.date === "last_7_days";
  const loadingPastDate = firstLimit !== null && query.isPlaceholderData;
  // A reload counts too: a page added in the middle of it would stop it.
  const loading = query.isFetching;
  const onLoad = () => {
    if (loading || page === undefined) return;
    if (hasMore) {
      void query.fetchNextPage({ cancelRefetch: false });
      return;
    }
    setHeld(page);
    ask.onPastDate(olderLimit(page.items.length));
  };

  return {
    page,
    readAt: query.dataUpdatedAt,
    shownDate,
    state,
    noJobsYet,
    older: page && (hasMore || pastDate || loadingPastDate) ? { onLoad, loading } : null,
    retry: () => {
      if (day.zone === "failed") day.retry();
      // Only the older page failed: ask for it again. After a 403 or 404 nothing held is shown,
      // so everything is read again.
      else if (query.isFetchNextPageError && state !== "error") void query.fetchNextPage();
      else void query.refetch();
    },
  };
}
