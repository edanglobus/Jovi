// The jobs table's page state (filters, search text, open job) and its queries: the table by pages
// (use-jobs-pages.ts) and the calendar day, read once for time zone and techs.
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { useBusinesses } from "../../auth";
import { useBusinessDay, useDebouncedSearch, viewAllBusiness } from "../../ui";
import { jobTypesQuery } from "../api";
import { drillChip, type PageDrill, pageDrillHref } from "../drill";
import { type JobFilters, NO_FILTERS, type QuickView, withView } from "../jobs";
import { useJobPanel } from "./use-job-panel";
import { useJobsPages } from "./use-jobs-pages";
import { useLinkedRow, useLinkedSelection } from "./use-linked-job";

/** The chip of a drill from Insights (B266, B594): its words, from the page's techs and job types. */
function useDrillChip(
  businessId: string | null,
  drill: PageDrill | null,
  techs: { id: string; name: string }[],
): string | null {
  // Job type names only when the drill names a job type.
  const types = useQuery({
    ...jobTypesQuery(businessId as string),
    enabled: businessId !== null && drill !== null && "jobType" in drill,
  });
  return drill === null ? null : drillChip(drill, { techs, jobTypes: types.data ?? [] });
}

/**
 * The drill to ask with. It names no business: a business change drops it (and B never asks with
 * it). Another drill in the URL starts at page one.
 */
function useAskedDrill(
  businessId: string | null,
  drill: PageDrill | null,
  onDropDrill: () => void,
  toPageOne: () => void,
): PageDrill | null {
  const [drillBusiness, setDrillBusiness] = useState(businessId);
  const [dropDrill, setDropDrill] = useState(false);
  if (drillBusiness !== businessId) {
    setDrillBusiness(businessId);
    if (drill !== null) setDropDrill(true);
  }
  const drillHref = drill === null ? null : pageDrillHref(drill);
  const [shownDrill, setShownDrill] = useState(drillHref);
  if (shownDrill !== drillHref) {
    setShownDrill(drillHref);
    toPageOne();
    if (drillHref === null) setDropDrill(false);
  }
  useEffect(() => {
    if (dropDrill) onDropDrill();
  }, [dropDrill, onDropDrill]);
  return dropDrill ? null : drill;
}

/**
 * The view a link opened (`/jobs?view=unpaid`, B463). A new one in the URL starts the list over on it;
 * when the page moves to another view, for any reason, the URL is left.
 */
function useLinkedView(
  linked: QuickView | null,
  filters: JobFilters,
  startOver: (next: JobFilters) => void,
  onLeave: () => void,
) {
  const [shown, setShown] = useState(linked);
  if (shown !== linked) {
    setShown(linked);
    // Not when the page already moved on: its own pick stays.
    if (linked !== null) startOver(withView(NO_FILTERS, linked));
    else if (filters.view === shown) startOver(NO_FILTERS);
  }
  const movedOn = linked !== null && filters.view !== linked;
  useEffect(() => {
    if (movedOn) onLeave();
  }, [movedOn, onLeave]);
}

/**
 * The jobs page's state. `drill` (B266) and `linked` (B463) and `linkedJob` (B438) come from the URL;
 * `onLeaveUrl` goes to the plain /jobs, on ×, Clear filters or a business change.
 */
export function useJobs(
  drill: PageDrill | null = null,
  linked: QuickView | null = null,
  linkedJob: string | null = null,
  onLeaveUrl: () => void = () => undefined,
) {
  const businesses = useBusinesses();
  const businessId = viewAllBusiness(businesses);
  const day = useBusinessDay(businessId);
  const { timeZone, techs } = day;
  const [filters, setFilters] = useState<JobFilters>(
    linked ? withView(NO_FILTERS, linked) : NO_FILTERS,
  );
  const [search, setSearch] = useState("");
  // Set once older jobs were asked for past Last 7 days: how many rows page one then brings.
  const [firstLimit, setFirstLimit] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(linkedJob);
  // Page one also closes the open row: it may not be on the new page.
  const toPageOne = useCallback(() => {
    setFirstLimit(null);
    setSelectedId(null);
  }, []);
  const { asked: q, setAsked } = useDebouncedSearch(search, toPageOne);
  const startOver = (next: JobFilters) => {
    setFilters(next);
    setSearch("");
    setAsked(undefined);
    toPageOne();
  };
  useLinkedView(linked, filters, startOver, onLeaveUrl);
  // A new business starts clean, set during render so no search asks B with A's cursor or techs.
  const [shownBusiness, setShownBusiness] = useState(businessId);
  if (shownBusiness !== businessId) {
    setShownBusiness(businessId);
    startOver(NO_FILTERS);
  }
  const askedDrill = useAskedDrill(businessId, drill, onLeaveUrl, toPageOne);
  // After every start over above: the link's job stays open through it.
  useLinkedSelection(linkedJob, selectedId, setSelectedId, onLeaveUrl);
  const drillName = useDrillChip(businessId, askedDrill, techs);
  const list = useJobsPages({
    businessId,
    day,
    filters,
    q,
    drill: askedDrill,
    firstLimit,
    // Last 7 days has no more pages: drop only its start and keep the open job.
    onPastDate: (limit) => {
      setFilters((all) => ({ ...all, date: "up_to_today" }));
      setFirstLimit(limit);
    },
  });

  const listed = list.page?.items.find((job) => job.id === selectedId);
  const openId = list.wasRefused ? null : selectedId;
  const own = useLinkedRow(businessId, listed || openId !== linkedJob ? null : openId);
  const panel = useJobPanel({
    businessId,
    selectedId: openId,
    listed: listed ?? own.row,
    listedAt: listed ? list.readAt : own.readAt,
    timeZone,
  });

  const changeFilters = (next: JobFilters) => {
    setFilters(next);
    toPageOne();
  };
  return {
    businessId,
    page: list.page,
    wasRefused: list.wasRefused,
    shownDate: list.shownDate,
    state: list.state,
    noJobsYet: list.noJobsYet,
    canCreate: businessId !== null && (businesses[businessId] ?? []).includes("job.create"),
    older: list.older,
    // Rows show only once the zone is known; the fallback is never used to show a date.
    timeZone: timeZone ?? "UTC",
    techs,
    filters,
    search,
    drillChip: drillName,
    selectedId,
    ...panel,
    /** The link's job didn't open: asks for it again; null while there is nothing to say. */
    onRetryLinked: panel.openJob ? null : own.onRetry,
    onSearch: setSearch,
    onFilters: changeFilters,
    onReset: () => changeFilters(NO_FILTERS),
    onClearFilters: () => {
      startOver(NO_FILTERS);
      if (askedDrill) onLeaveUrl();
    },
    onDropDrill: onLeaveUrl,
    onSelect: setSelectedId,
    onCloseJob: () => setSelectedId(null),
    /** Assign tech in a row: the job's panel, where each tech has Assign (B374). */
    onAssign: setSelectedId,
    onRetry: list.retry,
  };
}
