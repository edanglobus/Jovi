// The jobs table's page state (filters, search text, open job) and its queries: the table by pages
// (use-jobs-pages.ts) and the calendar day, read once for time zone and techs.
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { useBusinesses } from "../../auth";
import { importJobsHref } from "../../imports";
import { useBusinessDay, useDebouncedSearch, viewAllBusiness } from "../../ui";
import { jobTypesQuery } from "../api";
import { drillChip, type LinkedJob, type PageDrill, pageDrillHref } from "../drill";
import { type JobFilters, NO_FILTERS, type QuickView, withView } from "../jobs";
import { useJobPanel } from "./use-job-panel";
import { type JobsPages, useJobsPages } from "./use-jobs-pages";
import { useLinkedRow, useLinkedSelection } from "./use-linked-job";
import { useOtherJob } from "./use-other-job";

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

type OpenPanelAsk = {
  businessId: string | null;
  timeZone: string | null;
  list: JobsPages;
  selectedId: string | null;
  linkedJob: LinkedJob | null;
  /** A job opened by name: the list may not hold it, as one a link opened. */
  namedId: string | null;
};

/**
 * The one open job: of the list, or of the business its link names (B708). That one opens whatever the
 * list does, and nothing asks the list's business for it.
 */
function useOpenPanel(ask: OpenPanelAsk) {
  const { businessId, timeZone, list, selectedId, linkedJob, namedId } = ask;
  const linkBusiness = linkedJob?.business ?? businessId;
  const isOther =
    businessId !== null && linkBusiness !== businessId && selectedId === linkedJob?.job;
  const other = useOtherJob(isOther ? linkBusiness : null, isOther ? selectedId : null);

  const openId = list.wasRefused || isOther ? null : selectedId;
  const listed = list.page?.items.find((job) => job.id === openId);
  const isNamed = openId === linkedJob?.job || openId === namedId;
  const own = useLinkedRow(businessId, listed || !isNamed ? null : openId);
  const panel = useJobPanel({
    businessId,
    selectedId: openId,
    listed: listed ?? own.row,
    listedAt: listed ? list.readAt : own.readAt,
    timeZone,
  });
  const onRetryOwn = panel.openJob ? null : own.onRetry;
  return {
    ...panel,
    late: [...other.panel.late, ...panel.late],
    /** The open job of another business and its panel; null: the panel is the list's. */
    other: isOther ? other : null,
    /** The link's job didn't open: asks for it again; null while there is nothing to say. */
    onRetryLinked: isOther ? other.onRetry : onRetryOwn,
  };
}

/**
 * The jobs page's state. `drill` (B266) and `linked` (B463) and `linkedJob` (B438) come from the URL;
 * `onLeaveUrl` goes to the plain /jobs, on ×, Clear filters or a business change.
 */
export function useJobs(
  drill: PageDrill | null = null,
  linked: QuickView | null = null,
  linkedJob: LinkedJob | null = null,
  onLeaveUrl: () => void = () => undefined,
) {
  const linkedId = linkedJob?.job ?? null;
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
  const [selectedId, setSelectedId] = useState<string | null>(linkedId);
  const [namedId, setNamedId] = useState<string | null>(null);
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
  useLinkedSelection(linkedId, selectedId, setSelectedId, onLeaveUrl);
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

  const open = useOpenPanel({ businessId, timeZone, list, selectedId, linkedJob, namedId });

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
    importHref:
      businessId !== null && (businesses[businessId] ?? []).includes("import.run")
        ? importJobsHref(businessId)
        : null,
    canCreate: businessId !== null && (businesses[businessId] ?? []).includes("job.create"),
    older: list.older,
    // Rows show only once the zone is known; the fallback is never used to show a date.
    timeZone: timeZone ?? "UTC",
    techs,
    filters,
    search,
    drillChip: drillName,
    selectedId,
    ...open,
    onSearch: setSearch,
    onFilters: changeFilters,
    onReset: () => changeFilters(NO_FILTERS),
    onClearFilters: () => {
      startOver(NO_FILTERS);
      if (askedDrill) onLeaveUrl();
    },
    onDropDrill: onLeaveUrl,
    onSelect: setSelectedId,
    /** Opens a job that may have left the list. */
    onOpenNamed: (id: string) => {
      setNamedId(id);
      setSelectedId(id);
    },
    onCloseJob: () => setSelectedId(null),
    /** Assign tech in a row: the job's panel, where each tech has Assign (B374). */
    onAssign: setSelectedId,
    onRetry: list.retry,
  };
}
