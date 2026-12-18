// The jobs table's page state (filters, search text, page, open job) and its two queries: the
// search, asked again on each change, and the calendar day, read once for time zone and techs.
import type { JobSearch } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { codeOf } from "../../../api-failure";
import { useBusinesses, useUserId } from "../../auth";
import { useBusinessDay, useDebouncedSearch, useOnline, viewAllBusiness } from "../../ui";
import { readJobs } from "../api";
import { type JobFilters, type JobsPageState, jobsState, NO_FILTERS, searchBody } from "../jobs";
import { useCancel } from "./use-cancel";
import { useChooseTech } from "./use-choose-tech";
import { useCorrection } from "./use-correction";
import { useJobDetail } from "./use-job-detail";
import { useResend } from "./use-resend";

export function useJobs() {
  const businesses = useBusinesses();
  const businessId = viewAllBusiness(businesses);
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
  const { asked: q, setAsked } = useDebouncedSearch(search, toPageOne);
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

  const detail = useJobDetail(businessId, selectedId);
  const selected = query.data?.items.find((job) => job.id === selectedId);
  // The open business's actions, for display only; the API checks each call.
  const actions = businessId === null ? [] : (businesses[businessId] ?? []);
  const correction = useCorrection(businessId, selected, actions);

  // B255: Resend and Choose a tech; `job.assign` is for display only, the API checks each call.
  const canAssign = actions.includes("job.assign");
  const resend = useResend(businessId, selectedId);
  const choose = useChooseTech(businessId, selectedId);
  // B227: Cancel job; `job.cancel` is for display only, the API decides.
  const canCancel = actions.includes("job.cancel");
  const cancel = useCancel(businessId, selectedId, selected?.techName ?? null);
  const userId = useUserId();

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
    detail,
    correction,
    canAssign,
    resend,
    choose,
    canCancel,
    cancel,
    userId,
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
