// A This month drill on the jobs page (B266): the search body parts and the chip words. The bar
// counts done jobs closed in the month (business time), so the list asks the same: the done range,
// never the start-time from/to. Spec: agent-os/specs/2026-12-18-2201-month-drilldown
// What got away counts canceled jobs, so its drill asks the canceled range (B523).
import { cancelKinds, type JobSearch, monthBounds } from "@jovi/shared";
import { t } from "../../i18n";
import {
  type DrillNames,
  drillMonthName,
  drillValueName,
  type JobsDrill,
  jobsDrillSearch,
} from "../ui";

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
export function drillBody(drill: JobsDrill, timeZone: string): Partial<JobSearch> {
  const { from, to } = monthBounds(drill.month, timeZone);
  if (drill.gotAway) return { cancelKinds: GOT_AWAY, canceledFrom: from, canceledTo: to };
  return { ...valuePart(drill), doneFrom: from, doneTo: to };
}

/** "Cash · November 2026", or "Done in November 2026" for a month only. */
export function drillChip(drill: JobsDrill, names: DrillNames): string {
  const month = drillMonthName(drill.month);
  const name = drillValueName(drill, names);
  return name === null ? t("ui.drill.doneIn", { month }) : t("ui.drill.chip", { name, month });
}

/** The one view a link opens (`UNPAID_JOBS_HREF`, B463); a month drill wins over it. */
type LinkedView = "unpaid";
export const linkedView = (search: Record<string, unknown>): LinkedView | null =>
  search.view === "unpaid" && search.month === undefined ? "unpaid" : null;

/**
 * The /jobs route's search: a good drill as it is, or the view of a link; anything else is dropped
 * whole (plain list).
 */
export const jobsSearch = (
  search: Record<string, unknown>,
): Partial<JobsDrill> & { view?: LinkedView } => {
  const view = linkedView(search);
  return view ? { view } : (jobsDrillSearch(search) ?? {});
};
