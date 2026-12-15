// The jobs table's page state (filters, search text, page, open job) and its two queries: the
// search, asked again on each change, and the calendar day, read once for time zone and techs.
import { businessClock, type JobSearch } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { codeOf } from "../../../api-failure";
import { useBusinesses } from "../../auth";
import { useOnline, viewAllBusiness } from "../../ui";
import { readBusinessDay, readJobs } from "../api";
import {
  type JobFilters,
  type JobsPageState,
  jobsState,
  NO_FILTERS,
  SEARCH_DEBOUNCE_MS,
  searchBody,
  searchText,
  type ZoneState,
} from "../jobs";

// Only to pick which calendar day to ask; never used for the jobs' dates.
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
/** Tech names and the time zone change rarely. */
const BUSINESS_DAY_STALE_MS = 10 * 60_000;

/** The search text as asked, 250 ms after the last key; `setAsked` skips the wait. */
function useDebounced(text: string, onSettle: () => void) {
  const [asked, setAsked] = useState<string | undefined>(undefined);
  useEffect(() => {
    const wanted = searchText(text);
    const timer = setTimeout(() => {
      if (wanted === asked) return;
      setAsked(wanted);
      onSettle();
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, asked, onSettle]);
  return { asked, setAsked };
}

function useBusinessDay(businessId: string | null) {
  const query = useQuery({
    queryKey: ["jobs", "businessDay", businessId],
    queryFn: () =>
      readBusinessDay(businessId as string, businessClock(new Date(), browserTimeZone()).day),
    enabled: businessId !== null,
    staleTime: BUSINESS_DAY_STALE_MS,
  });
  // Until the calendar answers the business time zone is unknown: the search waits for it.
  const zone: ZoneState = query.data ? "known" : query.isError ? "failed" : "loading";
  return {
    timeZone: query.data?.timeZone ?? null,
    techs: query.data?.techs ?? [],
    zone,
    retry: () => {
      void query.refetch();
    },
  };
}

export function useJobs() {
  const businessId = viewAllBusiness(useBusinesses());
  const online = useOnline();
  const day = useBusinessDay(businessId);
  const { timeZone, techs } = day;
  const [filters, setFilters] = useState<JobFilters>(NO_FILTERS);
  const [search, setSearch] = useState("");
  // The cursor of each page asked so far; page one has none. Any change goes back to page one.
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Page one also closes the open row: it may not be on the new page.
  const toPageOne = useCallback(() => {
    setCursors([undefined]);
    setSelectedId(null);
  }, []);
  const { asked: q, setAsked } = useDebounced(search, toPageOne);
  // A new business starts clean, set during render so no search asks B with A's cursor or techs.
  const [shownBusiness, setShownBusiness] = useState(businessId);
  if (shownBusiness !== businessId) {
    setShownBusiness(businessId);
    setFilters(NO_FILTERS);
    setSearch("");
    setAsked(undefined);
    toPageOne();
  }
  const cursor = cursors.at(-1);
  const body =
    businessId === null || timeZone === null
      ? null
      : searchBody({ businessId, filters, q, cursor, now: new Date(), timeZone });

  const query = useQuery({
    queryKey: ["jobs", "search", body],
    queryFn: () => readJobs(body as NonNullable<typeof body>),
    enabled: body !== null,
    staleTime: 0,
    // The held page stays while the next one loads, but never another business's rows.
    // Customer addresses leave memory with the page (gcTime 0).
    placeholderData: (previous, previousQuery) =>
      (previousQuery?.queryKey[2] as JobSearch | null | undefined)?.businessId === businessId
        ? previous
        : undefined,
    gcTime: 0,
  });

  const state: JobsPageState =
    businessId === null
      ? "no_access"
      : jobsState(
          {
            isPending: query.isPending,
            hasData: query.data !== undefined,
            isEmpty: query.data !== undefined && query.data.items.length === 0,
            errorCode: query.error ? (codeOf(query.error) ?? "internal") : null,
            online,
          },
          day.zone,
        );

  const changeFilters = (next: JobFilters) => {
    setFilters(next);
    toPageOne();
  };
  return {
    page: query.data,
    state,
    // Rows show only once the zone is known; the fallback is never used to show a date.
    timeZone: timeZone ?? "UTC",
    techs,
    filters,
    search,
    pageNumber: cursors.length,
    selectedId,
    onSearch: setSearch,
    onFilters: changeFilters,
    onReset: () => changeFilters(NO_FILTERS),
    onClearFilters: () => {
      changeFilters(NO_FILTERS);
      setSearch("");
      setAsked(undefined);
    },
    onSelect: setSelectedId,
    onCloseJob: () => setSelectedId(null),
    onBack: () => {
      setSelectedId(null);
      setCursors((all) => (all.length > 1 ? all.slice(0, -1) : all));
    },
    onAhead: () => {
      const nextCursor = query.data?.nextCursor;
      if (!nextCursor) return;
      setSelectedId(null);
      setCursors((all) => [...all, nextCursor]);
    },
    onRetry: () => {
      if (day.zone === "failed") day.retry();
      else void query.refetch();
    },
  };
}
