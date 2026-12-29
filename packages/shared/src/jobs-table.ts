// The Jobs table's page and group rules, one copy for the web and the phone (B505). The API picks,
// orders and counts; each app has its own words. Spec: agent-os/specs/2026-12-23-1646-phone-jobs-v4

import { addDays } from "./calendar/calendar";
import { DEFAULT_LOCALE } from "./constants/locales";
import type { JobsTablePage, JobsTableRow } from "./contract/jobs";
import { formatDay } from "./format/date";
import { dateTimeFormat } from "./format/kept-formats";
import { paidCents } from "./tax";

const MINUTE_MS = 60_000;
const HOUR = 60;
const DAY = 24 * HOUR;

/** The pages read so far as one: every row once, and the newest page's counts and groups. */
export function onePage(pages: readonly JobsTablePage[]): JobsTablePage | undefined {
  const last = pages.at(-1);
  if (!last || pages.length === 1) return last;
  // A job that changed between two reads can be on both pages.
  const items = new Map<string, JobsTableRow>();
  const groups = new Map<string | null, JobsTablePage["groups"][number]>();
  for (const page of pages) {
    for (const row of page.items) if (!items.has(row.id)) items.set(row.id, row);
    for (const group of page.groups) groups.set(group.day, group);
  }
  return { ...last, items: [...items.values()], groups: [...groups.values()] };
}

/** The rows of one group: a job that needs you is only in that group (day null), not in its day. */
export const jobsGroupRows = (page: JobsTablePage, day: string | null): JobsTableRow[] =>
  page.items.filter((row) => (row.needsYou ? null : row.day) === day);

export type JobsGroupKind =
  | "needs_you"
  | "rest_of_today"
  | "today"
  | "tomorrow"
  | "yesterday"
  | "other_day";

/** What a group is. `afterNeedsYou`: a Needs you group is over it, so today is only the rest. */
export function jobsGroupKind(
  day: string | null,
  today: string,
  afterNeedsYou: boolean,
): JobsGroupKind {
  if (day === null) return "needs_you";
  if (day === today) return afterNeedsYou ? "rest_of_today" : "today";
  if (day === addDays(today, 1)) return "tomorrow";
  if (day === addDays(today, -1)) return "yesterday";
  return "other_day";
}

/** Today in the order a person works it: what goes on now, what is still to do, what is finished. */
export type TodayPart = "now" | "to_do" | "done";

const TODAY_PARTS: TodayPart[] = ["now", "to_do", "done"];

export function todayPartOf({ status }: Pick<JobsTableRow, "status">): TodayPart {
  if (status === "done" || status === "canceled") return "done";
  return status === "on_the_way" || status === "arrived" ? "now" : "to_do";
}

/** Today's jobs in their parts, each in the order they came; a part with none is left out. */
export const todayParts = <Row extends Pick<JobsTableRow, "status">>(
  rows: readonly Row[],
): { part: TodayPart; rows: Row[] }[] =>
  TODAY_PARTS.map((part) => ({
    part,
    rows: rows.filter((row) => todayPartOf(row) === part),
  })).filter(({ rows: some }) => some.length > 0);

/** What the customer of a job still owes: its sent invoice, else a job closed as not paid (B933), whose
 * `cents` are null while it has no price. Null: nothing is owed. */
export function owedOn({
  unpaidInvoice,
  notPaid,
}: Pick<JobsTableRow, "unpaidInvoice" | "notPaid">): { cents: number | null } | null {
  if (unpaidInvoice) return { cents: unpaidInvoice.totalCents };
  return notPaid ? { cents: notPaid.totalCents } : null;
}

/** What a row adds to its group's money, as `jobs.jobs_table` counts it. */
export function rowCents(row: JobsTableRow): number {
  if (row.waitingEstimateCents !== undefined) return row.waitingEstimateCents;
  const owed = owedOn(row);
  if (owed) return owed.cents ?? 0;
  if (row.status === "canceled") return 0;
  return (row.status === "done" ? paidCents(row) : row.quotedPriceCents) ?? 0;
}

export interface JobsGroupView {
  id: string;
  /** Null: Needs you. */
  day: string | null;
  /** Only today, and only when all of it is read: a part of a part would count wrong. */
  part: TodayPart | null;
  jobs: number;
  totalCents: number;
  rows: JobsTableRow[];
}

/** The groups in the API's order, with today cut into its parts. */
export const jobsGroupViews = (page: JobsTablePage): JobsGroupView[] =>
  page.groups.flatMap(({ day, jobs, totalCents }): JobsGroupView[] => {
    const rows = jobsGroupRows(page, day);
    if (day !== page.today || rows.length !== jobs) {
      return [{ id: day ?? "needs-you", day, part: null, jobs, totalCents, rows }];
    }
    return todayParts(rows).map(({ part, rows: some }) => ({
      id: `${day}-${part}`,
      day,
      part,
      jobs: some.length,
      totalCents: some.reduce((sum, row) => sum + rowCents(row), 0),
      rows: some,
    }));
  });

/** "Sat, Dec 19", with the year when it is not this one. */
export function jobsDayText(day: string, today: string): string {
  if (day.slice(0, 4) === today.slice(0, 4)) return formatDay(day, DEFAULT_LOCALE);
  return dateTimeFormat(DEFAULT_LOCALE, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

/** From 1 min: the minute the start passes already says "1 min late". */
export const minutesSince = (at: string, now: Date): number =>
  Math.max(1, Math.floor((now.getTime() - Date.parse(at)) / MINUTE_MS));

/** Which words a length takes, and their numbers: "40 min", "2 h", "1 h 5 min", "2 days". */
export function spanOf(minutes: number): {
  unit: "minutes" | "hours" | "hoursMinutes" | "days";
  values: Record<string, number>;
} {
  if (minutes >= DAY) return { unit: "days", values: { count: Math.floor(minutes / DAY) } };
  if (minutes < HOUR) return { unit: "minutes", values: { minutes } };
  const hours = Math.floor(minutes / HOUR);
  const rest = minutes % HOUR;
  return rest === 0
    ? { unit: "hours", values: { hours } }
    : { unit: "hoursMinutes", values: { hours, minutes: rest } };
}
