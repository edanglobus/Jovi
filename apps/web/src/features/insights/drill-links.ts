// This month's drill links (B266, designs 212:10779 and 72:2594 "click a bar to open the filtered
// jobs"): which bar, row, column and highlight opens which jobs list. Each is keyed like the card's
// own key. A line with no value ("Not set", no tech) has no entry: the search has no "none" filter.
// Spec: agent-os/specs/2026-12-18-2201-month-drilldown
import { DAY_HOURS, type Highlight, type MonthBreakdowns, WEEKDAYS } from "@jovi/shared";
import { personName, t } from "../../i18n";
import {
  type DrillNames,
  drillMonthName,
  drillValueName,
  type JobsDrill,
  jobsDrillHref,
} from "../ui";

type Entry = [key: string, drill: JobsDrill];
const GROUPS = [
  "trend",
  "jobTypes",
  "techs",
  "payments",
  "sources",
  "weekdays",
  "hours",
  "highlights",
] as const;
type Group = (typeof GROUPS)[number];

/** A highlight's drill: its value in the month, or the best month's done jobs. */
function highlightEntry(month: string, highlight: Highlight): Entry {
  if (highlight.kind === "top_job_type") {
    return [highlight.kind, { month, jobType: highlight.jobTypeId }];
  }
  if (highlight.kind === "top_payment_method") {
    return [highlight.kind, { month, payment: highlight.method }];
  }
  if (highlight.kind === "top_tech") return [highlight.kind, { month, tech: highlight.techId }];
  return [highlight.kind, { month: highlight.month }];
}

/** Only lines with a value link. */
const valued = <T, V>(lines: T[], value: (line: T) => V | null, entry: (value: V) => Entry) =>
  lines.flatMap((line) => {
    const one = value(line);
    return one === null ? [] : [entry(one)];
  });

function entries(b: MonthBreakdowns): Record<Group, Entry[]> {
  const { month } = b;
  return {
    trend: b.revenueByMonth.map((one) => [one.month, { month: one.month }]),
    jobTypes: (b.profitByJobType ?? []).map((line) => [
      line.jobTypeId,
      { month, jobType: line.jobTypeId },
    ]),
    techs: valued(
      b.byTech,
      (line) => line.techId,
      (tech) => [tech, { month, tech }],
    ),
    payments: valued(
      b.byPaymentMethod,
      (line) => line.method,
      (payment) => [payment, { month, payment }],
    ),
    sources: valued(
      b.byLeadSource,
      (line) => line.leadSource,
      (source) => [source, { month, source }],
    ),
    weekdays: Array.from({ length: WEEKDAYS }, (_, weekday) => [
      String(weekday),
      { month, weekday },
    ]),
    hours: Array.from({ length: DAY_HOURS }, (_, hour) => [String(hour), { month, hour }]),
    highlights: b.highlights.map((highlight) => highlightEntry(month, highlight)),
  };
}

export type DrillLinks = Record<Group, Partial<Record<string, string>>>;
export type DrillTarget = { href: string; label: string };
/** A card's links by its rows' or columns' keys; a key with none stays plain. */
export type Drills = Partial<Record<string, DrillTarget>>;
export type DrillTargets = Record<Group, Drills>;

function mapped<T>(b: MonthBreakdowns, each: (drill: JobsDrill, group: Group) => T) {
  const all = entries(b);
  return Object.fromEntries(
    GROUPS.map((group) => [
      group,
      Object.fromEntries(all[group].map(([key, drill]) => [key, each(drill, group)])),
    ]),
  ) as Record<Group, Partial<Record<string, T>>>;
}

/** The jobs list href of every linked bar, row, column and highlight. */
export const drillLinks = (b: MonthBreakdowns): DrillLinks =>
  mapped(b, (drill) => jobsDrillHref(drill));

/** Tech and job type names as the cards show them. */
const namesOf = (b: MonthBreakdowns): DrillNames => ({
  techs: b.byTech.flatMap((line) =>
    line.techId ? [{ id: line.techId, name: personName(line.name) }] : [],
  ),
  jobTypes: (b.profitByJobType ?? []).map((line) => ({ id: line.jobTypeId, name: line.name })),
});

/** "Open Cash jobs, November 2026", or "Open done jobs, October 2026" for a month only. */
export function drillLabel(drill: JobsDrill, names: DrillNames): string {
  const month = drillMonthName(drill.month);
  const name = drillValueName(drill, names);
  return name === null ? t("ui.drill.openMonth", { month }) : t("ui.drill.open", { name, month });
}

/** "See jobs: Cash, November 2026": a highlight's link reads "See jobs", so its name starts so. */
function seeJobsLabel(drill: JobsDrill, names: DrillNames): string {
  const month = drillMonthName(drill.month);
  const name = drillValueName(drill, names);
  return name === null
    ? t("insights.seeJobsOfMonth", { month })
    : t("insights.seeJobsOf", { name, month });
}

/** Href and link name of every linked bar, row, column and highlight. */
export function drillTargets(b: MonthBreakdowns): DrillTargets {
  const names = namesOf(b);
  return mapped(b, (drill, group) => ({
    href: jobsDrillHref(drill),
    label: (group === "highlights" ? seeJobsLabel : drillLabel)(drill, names),
  }));
}
