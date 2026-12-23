// The jobs table's page state (filters, search text, open job) and its queries: the table by pages
// (use-jobs-pages.ts) and the calendar day, read once for time zone and techs.
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { useBusinesses, useUserId } from "../../auth";
import {
  type JobsDrill,
  jobsDrillHref,
  useBusinessDay,
  useDebouncedSearch,
  viewAllBusiness,
} from "../../ui";
import { jobTypesQuery } from "../api";
import { chooseTechShown } from "../assign";
import { drillChip } from "../drill";
import { type JobFilters, NO_FILTERS } from "../jobs";
import { useCancel } from "./use-cancel";
import { useChooseTech } from "./use-choose-tech";
import { useCloseJob } from "./use-close-job";
import { useClosePhoto } from "./use-close-photo";
import { useCorrection } from "./use-correction";
import { useEditJob } from "./use-edit-job";
import { useJobDetail } from "./use-job-detail";
import { useJobShare } from "./use-job-share";
import { useJobsPages } from "./use-jobs-pages";
import { useOpenJob } from "./use-open-job";
import { useResend } from "./use-resend";
import { useSendFree } from "./use-send-free";

/** The chip of a This month drill (B266): its words, from the page's techs and job types. */
function useDrillChip(
  businessId: string | null,
  drill: JobsDrill | null,
  techs: { id: string; name: string }[],
): string | null {
  // Job type names only when the drill names a job type.
  const types = useQuery({
    ...jobTypesQuery(businessId as string),
    enabled: businessId !== null && drill?.jobType !== undefined,
  });
  return drill === null ? null : drillChip(drill, { techs, jobTypes: types.data ?? [] });
}

/**
 * The drill to ask with. It names no business: a business change drops it (and B never asks with
 * it). Another drill in the URL starts at page one.
 */
function useAskedDrill(
  businessId: string | null,
  drill: JobsDrill | null,
  onDropDrill: () => void,
  toPageOne: () => void,
): JobsDrill | null {
  const [drillBusiness, setDrillBusiness] = useState(businessId);
  const [dropDrill, setDropDrill] = useState(false);
  if (drillBusiness !== businessId) {
    setDrillBusiness(businessId);
    if (drill !== null) setDropDrill(true);
  }
  const drillHref = drill === null ? null : jobsDrillHref(drill);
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
 * The jobs page's state. `drill` comes from the URL (B266); `onDropDrill` leaves it (goes to
 * /jobs), on ×, Clear filters or a business change.
 */
export function useJobs(drill: JobsDrill | null = null, onDropDrill: () => void = () => undefined) {
  const businesses = useBusinesses();
  const businessId = viewAllBusiness(businesses);
  const day = useBusinessDay(businessId);
  const { timeZone, techs } = day;
  const [filters, setFilters] = useState<JobFilters>(NO_FILTERS);
  const [search, setSearch] = useState("");
  // Set once older jobs were asked for past Last 7 days: how many rows page one then brings.
  const [firstLimit, setFirstLimit] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Page one also closes the open row: it may not be on the new page.
  const toPageOne = useCallback(() => {
    setFirstLimit(null);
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
  const askedDrill = useAskedDrill(businessId, drill, onDropDrill, toPageOne);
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

  const detail = useJobDetail(businessId, selectedId);
  const listed = list.page?.items.find((job) => job.id === selectedId);
  // The list may drop the job while its panel is open.
  const selected = useOpenJob(businessId, selectedId, listed, detail);
  // The open business's actions, for display only; the API checks each call.
  const actions = businessId === null ? [] : (businesses[businessId] ?? []);
  const correction = useCorrection(businessId, selected, actions);
  // B296: an open job's tech share; `team.manage` is for display only, the API decides.
  const status = detail.state === "ready" ? detail.job.status : selected?.status;
  const share = useJobShare(businessId, selectedId, status, actions);

  // B374: Who can take it, Send and Resend; `job.assign` is for display only, the API checks each call.
  const canAssign = actions.includes("job.assign");
  const resend = useResend(businessId, selectedId);
  const choose = useChooseTech(
    businessId,
    selected ?? null,
    status !== undefined && chooseTechShown(status, canAssign),
  );
  const sendFree = useSendFree(businessId, selected ?? null);
  // B227: Cancel job; `job.cancel` is for display only, the API decides.
  const canCancel = actions.includes("job.cancel");
  const cancel = useCancel(businessId, selectedId, selected?.techName ?? null);
  const userId = useUserId();
  // B273: Edit job; `job.create` is for display only, the API decides.
  const edit = useEditJob(businessId, selectedId, detail, actions);
  // B321: Close the job; `job.close` is for display only, the API decides.
  const close = useCloseJob(businessId, selected ?? null, detail, actions);
  // B314: a done job's close photo, asked when its drawer opens.
  const closePhoto = useClosePhoto(businessId, selectedId, status, timeZone ?? "UTC");

  const changeFilters = (next: JobFilters) => {
    setFilters(next);
    toPageOne();
  };
  return {
    page: list.page,
    shownDate: list.shownDate,
    state: list.state,
    older: list.older,
    // Rows show only once the zone is known; the fallback is never used to show a date.
    timeZone: timeZone ?? "UTC",
    techs,
    filters,
    search,
    drillChip: drillName,
    selectedId,
    openJob: selected,
    detail,
    correction,
    share,
    canAssign,
    resend,
    choose,
    sendFree,
    canCancel,
    cancel,
    edit,
    close,
    closePhoto,
    /** B334: the business whose jobs may have an Estimate card (`job.close`), else null. */
    estimatesOf: actions.includes("job.close") ? businessId : null,
    userId,
    onSearch: setSearch,
    onFilters: changeFilters,
    onReset: () => changeFilters(NO_FILTERS),
    onClearFilters: () => {
      changeFilters(NO_FILTERS);
      setSearch("");
      setAsked(undefined);
      if (askedDrill) onDropDrill();
    },
    onDropDrill,
    onSelect: setSelectedId,
    onCloseJob: () => setSelectedId(null),
    /** Assign tech in a row: the job's panel, where each tech has Assign (B374). */
    onAssign: setSelectedId,
    onRetry: list.retry,
  };
}
