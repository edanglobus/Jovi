// The jobs table's page state (filters, search text, page, open job) and its two queries: the
// search, asked again on each change, and the calendar day, read once for time zone and techs.
import { businessClock } from "@jovi/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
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
} from "../jobs";

const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
/** The business day is unknown until the calendar answers; tech names change rarely. */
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
  return {
    timeZone: query.data?.timeZone ?? browserTimeZone(),
    techs: query.data?.techs ?? [],
  };
}

export function useJobs() {
  const businessId = viewAllBusiness(useBusinesses());
  const online = useOnline();
  const { timeZone, techs } = useBusinessDay(businessId);
  const [filters, setFilters] = useState<JobFilters>(NO_FILTERS);
  const [search, setSearch] = useState("");
  // The cursor of each page asked so far; page one has none. Any change goes back to page one.
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const toPageOne = useCallback(() => setCursors([undefined]), []);
  const { asked: q, setAsked } = useDebounced(search, toPageOne);
  const cursor = cursors.at(-1);
  const body =
    businessId === null
      ? null
      : searchBody({ businessId, filters, q, cursor, now: new Date(), timeZone });

  const query = useQuery({
    queryKey: ["jobs", "search", body],
    queryFn: () => readJobs(body as NonNullable<typeof body>),
    enabled: body !== null,
    staleTime: 0,
    // The held page stays while the next one loads; customer addresses leave memory with the page.
    placeholderData: keepPreviousData,
    gcTime: 0,
  });

  const state: JobsPageState =
    businessId === null
      ? "no_access"
      : jobsState({
          isPending: query.isPending,
          hasData: query.data !== undefined,
          isEmpty: query.data !== undefined && query.data.items.length === 0,
          errorCode: query.error ? (codeOf(query.error) ?? "internal") : null,
          online,
        });

  const changeFilters = (next: JobFilters) => {
    setFilters(next);
    toPageOne();
  };
  return {
    page: query.data,
    state,
    timeZone,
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
    onBack: () => setCursors((all) => (all.length > 1 ? all.slice(0, -1) : all)),
    onAhead: () => {
      const nextCursor = query.data?.nextCursor;
      if (nextCursor) setCursors((all) => [...all, nextCursor]);
    },
    onRetry: () => {
      void query.refetch();
    },
  };
}
