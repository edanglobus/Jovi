// The Jobs table in words (B345, design v4 jobs-table): the pages read so far as one list, the
// bands, and what each row says. The API picks, orders and counts; this only says it.
// Spec: agent-os/specs/2026-12-22-2006-web-jobs-v4
import {
  addDays,
  businessClock,
  type Cents,
  callUrl,
  DEFAULT_LOCALE,
  formatDay,
  formatMoney,
  formatTime,
  type JobStatus,
  type JobsTablePage,
  type JobsTableRow,
} from "@jovi/shared";
import type {
  BadgeTone,
  DataTableAction,
  DataTableGroup,
  DataTableTextProps,
  DataTableTotals,
} from "@jovi/ui/web";
import { personName, type TextKey, t } from "../../i18n";
import { type DateFilter, jobTechName, jobTitle } from "./jobs";

const DOT = " · ";
const MINUTE_MS = 60_000;
const HOUR = 60;
const DAY = 24 * HOUR;

const joined = (parts: (string | null)[], by: string) =>
  parts.filter((part) => part !== null).join(by);
const money = (cents: number) => formatMoney(cents as Cents);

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

/** "Sat, Dec 19", with the year when it is not this one. */
function dateText(day: string, today: string): string {
  if (day.slice(0, 4) === today.slice(0, 4)) return formatDay(day, DEFAULT_LOCALE);
  return new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

function bandTitle(day: string | null, today: string, afterNeedsYou: boolean): string {
  if (day === null) return t("jobs.band.needsYou");
  if (day === today) return t(afterNeedsYou ? "jobs.band.restOfToday" : "jobs.band.today");
  if (day === addDays(today, 1)) return t("jobs.band.tomorrow");
  if (day === addDays(today, -1)) return t("jobs.band.yesterday");
  return dateText(day, today);
}

/** The bands in the API's order, each with its rows and the API's numbers for the whole group. */
export function bandsOf(page: JobsTablePage, today: string): DataTableGroup<JobsTableRow>[] {
  const needsYou = page.groups.some((group) => group.day === null);
  return page.groups.map(({ day, jobs, totalCents }) => ({
    id: day ?? "needs-you",
    title: bandTitle(day, today, needsYou),
    total: t("jobs.band.total", { count: jobs, total: money(totalCents) }),
    rows: page.items.filter((row) => (row.needsYou ? null : row.day) === day),
  }));
}

export const totalsStrip = ({ totals }: JobsTablePage): DataTableTotals => ({
  items: [
    { label: t("jobs.totals.jobs"), value: String(totals.jobs) },
    { label: t("jobs.totals.total"), value: money(totals.totalCents) },
    { label: t("jobs.totals.paid"), value: money(totals.paidCents), tone: "success" },
    { label: t("jobs.totals.toDo"), value: money(totals.stillToDoCents) },
  ],
  short: t("jobs.totals.short", {
    count: totals.jobs,
    paid: formatMoney(totals.paidCents as Cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true }),
  }),
});

/** "Showing 8 of 128 jobs" */
export const shownText = (page: JobsTablePage): string | undefined =>
  page.totals.jobs === page.allJobs
    ? undefined
    : t("jobs.shown", { shown: page.totals.jobs, count: page.allJobs });

/** "8 of 8 jobs from the last 7 days" */
export const heldText = (page: JobsTablePage, date: DateFilter | null): string =>
  t(date ? `jobs.held.${date}` : "jobs.held", {
    held: page.items.length,
    count: page.totals.jobs,
  });

/** "40 min", "1 h 5 min", "2 days" */
function spanText(minutes: number): string {
  if (minutes >= DAY) return t("jobs.span.days", { count: Math.floor(minutes / DAY) });
  if (minutes < HOUR) return t("jobs.span.minutes", { minutes });
  const hours = Math.floor(minutes / HOUR);
  const rest = minutes % HOUR;
  return rest === 0
    ? t("jobs.span.hours", { hours })
    : t("jobs.span.hoursMinutes", { hours, minutes: rest });
}

/** How late, or how soon a job with no tech starts today; null when there is no hurry to show. */
function hurryText(job: JobsTableRow, today: string, now: Date): string | null {
  if (job.lateSince) {
    const late = Math.floor((now.getTime() - Date.parse(job.lateSince)) / MINUTE_MS);
    return t("jobs.when.late", { time: spanText(Math.max(0, late)) });
  }
  const left = Math.ceil((Date.parse(job.start) - now.getTime()) / MINUTE_MS);
  if (job.needsYou !== "no_tech" || job.day !== today || left <= 0) return null;
  return t("jobs.when.in", { time: spanText(left) });
}

export interface WhenText {
  /** "3:00 PM" over "Today, in 50 min". */
  cell: DataTableTextProps;
  /** Under 900 px: "3:00 PM · in 50 min"; the day only when it is not today. */
  short: string;
  late: boolean;
}

/** When the job starts, by the business's clock and never the browser's. */
export function whenText(job: JobsTableRow, timeZone: string, now: Date): WhenText {
  const today = businessClock(now, timeZone).day;
  const time = formatTime(job.start, { locale: DEFAULT_LOCALE, timeZone });
  const date = job.day === today ? null : dateText(job.day, today);
  const hurry = hurryText(job, today, now);
  const late = job.lateSince !== null;
  const line = joined([date ?? t("jobs.band.today"), hurry], ", ");
  const shortLine = joined([date, hurry], ", ");
  return {
    cell: { top: time, bottom: line, ...(late && { tone: "error" }) },
    short: shortLine ? `${time}${DOT}${shortLine}` : time,
    late,
  };
}

/** The customer over the job; with no name (or no `customer.view`), the job type and number. */
export function customerText(job: JobsTableRow): DataTableTextProps {
  if (job.customerName) {
    return { top: job.customerName, bottom: joined([job.jobType.name, job.address], DOT) };
  }
  return { top: jobTitle(job), ...(job.address && { bottom: job.address }) };
}

/** The tech's name, or the gray words when there is none. */
export function techText(job: JobsTableRow): { name: string } | { none: string } {
  const name = jobTechName(job);
  if (name !== null) return { name };
  const closed = job.status === "done" || job.status === "canceled";
  return { none: t(closed ? "jobs.none" : "jobs.noTechYet") };
}

const STATUS_LOOK: Record<JobStatus, { word: TextKey; tone: BadgeTone }> = {
  new: { word: "jobs.needsTech", tone: "warning" },
  offered: { word: "jobs.needsTech", tone: "warning" },
  accepted: { word: "status.accepted", tone: "neutral" },
  on_the_way: { word: "status.on_the_way", tone: "info" },
  arrived: { word: "status.arrived", tone: "info" },
  done: { word: "status.done", tone: "success" },
  canceled: { word: "status.canceled", tone: "error" },
};

/** The status in the panel's head: the row's, but an offered job says so (B374). */
export const headStatus = (
  job: Pick<JobsTableRow, "status">,
): { words: string; tone: BadgeTone } => ({
  words: t(job.status === "offered" ? "status.offered" : STATUS_LOOK[job.status].word),
  tone: STATUS_LOOK[job.status].tone,
});

export function statusText(job: JobsTableRow): { words: string; tone: BadgeTone } {
  const { word, tone } = STATUS_LOOK[job.status];
  return { words: joined([t(word), job.urgent ? t("jobs.urgent") : null], DOT), tone };
}

/** The quote of an open job, what a done one was paid; a canceled one has no charge. */
export function amountText(job: JobsTableRow): DataTableTextProps {
  if (job.status === "canceled") return { top: t("jobs.amount.noCharge"), muted: true };
  const done = job.status === "done";
  const cents = done ? job.amountCents : job.quotedPriceCents;
  if (cents === null) return { top: t("jobs.none"), muted: true };
  return { top: money(cents), bottom: t(done ? "jobs.amount.paid" : "jobs.amount.quote") };
}

/** Who a row is about, in the names of its buttons. */
const rowName = (job: JobsTableRow): string => job.customerName ?? jobTitle(job);

export const openLabel = (job: JobsTableRow): string => t("jobs.open", { name: rowName(job) });

/** The row's one button: assign a tech, or call the one who is late or didn't close the job. */
export function rowButton(
  job: JobsTableRow,
  canAssign: boolean,
  onAssign: (jobId: string) => void,
): DataTableAction | null {
  if (job.needsYou === "no_tech") {
    if (!canAssign) return null;
    return {
      label: t("jobs.button.assign"),
      name: t("jobs.button.assignTo", { name: rowName(job) }),
      onSelect: () => onAssign(job.id),
    };
  }
  if (job.needsYou === null || !job.techPhone) return null;
  const label = t("jobs.button.call", {
    name: job.techName?.trim().split(/\s+/)[0] || personName(null),
  });
  return {
    label,
    name: t("jobs.button.callAbout", { button: label, name: rowName(job) }),
    href: callUrl(job.techPhone),
  };
}
