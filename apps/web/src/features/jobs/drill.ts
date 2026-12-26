// A This month drill on the jobs page (B266): the search body parts and the chip words. The bar
// counts done jobs closed in the month (business time), so the list asks the same: the done range,
// never the start-time from/to. Spec: agent-os/specs/2026-12-18-2201-month-drilldown
// What got away counts canceled jobs, so its drill asks the canceled range (B523).
// The Estimates card's drill has no month: the jobs whose estimate waits (B594).
import {
  cancelKinds,
  isUuid,
  type JobSearch,
  type JobsTableSearch,
  MAX_ESTIMATES_COUNTED,
  monthBounds,
} from "@jovi/shared";
import { t } from "../../i18n";
import {
  type DrillNames,
  drillMonthName,
  drillValueName,
  ESTIMATES_WAITING_HREF,
  type JobsDrill,
  jobsDrillHref,
  jobsDrillSearch,
} from "../ui";

/** `ESTIMATES_WAITING_HREF`: the jobs whose estimate waits for an answer. */
type EstimatesDrill = { estimates: "waiting" };
/** What a link from Insights opens the page on. */
export type PageDrill = JobsDrill | EstimatesDrill;

const isEstimates = (drill: PageDrill): drill is EstimatesDrill => "estimates" in drill;

/** The drill in a router search; a month or a view wins over the estimates. */
export function jobsPageDrill(search: Record<string, unknown>): PageDrill | null {
  if (search.month !== undefined || search.view !== undefined) return jobsDrillSearch(search);
  return search.estimates === "waiting" ? { estimates: "waiting" } : null;
}

export const pageDrillHref = (drill: PageDrill): string =>
  isEstimates(drill) ? ESTIMATES_WAITING_HREF : jobsDrillHref(drill);

/** A job made by mistake is not one that got away. */
const GOT_AWAY = cancelKinds.filter((kind) => kind !== "made_by_mistake");

/** The value's own filter, if the drill has one. */
function valuePart(drill: JobsDrill): Partial<JobSearch> {
  if (drill.payment) return { paymentMethods: [drill.payment] };
  if (drill.source) return { leadSources: [drill.source] };
  if (drill.weekday !== undefined) return { weekdays: [drill.weekday] };
  if (drill.hour !== undefined) return { hours: [drill.hour] };
  if (drill.tech) return { techIds: [drill.tech] };
  if (drill.jobType) return { jobTypeIds: [drill.jobType] };
  return {};
}

/** The drill's search parts: its value and the month's range in the business time zone. */
export function drillBody(drill: PageDrill, timeZone: string): Partial<JobsTableSearch> {
  if (isEstimates(drill)) return { estimateWaiting: true };
  const { from, to } = monthBounds(drill.month, timeZone);
  if (drill.gotAway) return { cancelKinds: GOT_AWAY, canceledFrom: from, canceledTo: to };
  return { ...valuePart(drill), doneFrom: from, doneTo: to };
}

/** "Cash · November 2026", or "Done in November 2026" for a month only. */
export function drillChip(drill: PageDrill, names: DrillNames): string {
  if (isEstimates(drill)) return t("jobs.chip.estimatesWaiting", { count: MAX_ESTIMATES_COUNTED });
  const month = drillMonthName(drill.month);
  const name = drillValueName(drill, names);
  return name === null ? t("ui.drill.doneIn", { month }) : t("ui.drill.chip", { name, month });
}

/** The one view a link opens (`UNPAID_JOBS_HREF`, B463); a month drill wins over it. */
type LinkedView = "unpaid";
export const linkedView = (search: Record<string, unknown>): LinkedView | null =>
  search.view === "unpaid" && search.month === undefined ? "unpaid" : null;

/** `business` only when the link names one (B708). */
export type LinkedJob = { job: string; business?: string };

const isId = (value: unknown): value is string => typeof value === "string" && isUuid(value);

/**
 * The one job a link opens (`jobHref`, B438); a month, a view or the estimates win over it. With a bad
 * `business` no job opens: it must never be asked of the business Jobs shows.
 */
export function linkedJob(search: Record<string, unknown>): LinkedJob | null {
  const { job, business, month, view, estimates } = search;
  if (month !== undefined || view !== undefined || estimates !== undefined) return null;
  if (!isId(job)) return null;
  if (business === undefined) return { job };
  return isId(business) ? { job, business } : null;
}

/**
 * The /jobs route's search: a good drill as it is, or the view or the job of a link; anything else is dropped
 * whole (plain list).
 */
export const jobsSearch = (
  search: Record<string, unknown>,
): Partial<JobsDrill> & Partial<EstimatesDrill> & Partial<LinkedJob> & { view?: LinkedView } => {
  const view = linkedView(search);
  if (view) return { view };
  return linkedJob(search) ?? jobsPageDrill(search) ?? {};
};
