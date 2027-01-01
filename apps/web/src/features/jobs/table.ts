// The Jobs table in words (B345, design v4 jobs-table): the pages read so far as one list, the
// bands, and what each row says. The API picks, orders and counts; this only says it.
// Spec: agent-os/specs/2026-12-22-2006-web-jobs-v4
import {
  businessClock,
  type Cents,
  callUrl,
  DEFAULT_LOCALE,
  firstNameOf,
  formatMoney,
  formatTime,
  type JobsGroupView,
  type JobsTablePage,
  type JobsTableRow,
  jobsDayText,
  jobsGroupKind,
  jobsGroupViews,
  lateNote,
  minutesSince,
  owedOn,
  paidCents,
  type StatusDot,
  shortAddress,
  spanOf,
  statusDot,
  statusWord,
} from "@jovi/shared";
import type {
  DataTableAction,
  DataTableGroup,
  DataTableTextProps,
  DataTableTotals,
} from "@jovi/ui/web";
import { personName, t } from "../../i18n";
import { type DateFilter, isDaySpan, jobTechName, jobTitle, originalText } from "./jobs";

const DOT = " · ";
const MINUTE_MS = 60_000;

const BAND_TITLES = {
  needs_you: "jobs.band.needsYou",
  rest_of_today: "jobs.band.restOfToday",
  today: "jobs.band.today",
  tomorrow: "jobs.band.tomorrow",
  yesterday: "jobs.band.yesterday",
} as const;

const joined = (parts: (string | null)[], by: string) =>
  parts.filter((part) => part !== null).join(by);
const money = (cents: number) => formatMoney(cents as Cents);

const PART_TITLES = {
  now: "jobs.band.now",
  to_do: "jobs.band.toDo",
  done: "jobs.band.doneToday",
} as const;

function bandTitle(
  { day, part, rows }: JobsGroupView,
  today: string,
  afterNeedsYou: boolean,
): string {
  if (part === "done" && rows.some(({ status }) => status === "canceled")) {
    return t("jobs.band.doneOrCanceled");
  }
  if (part) return t(PART_TITLES[part]);
  const kind = jobsGroupKind(day, today, afterNeedsYou);
  if (kind !== "other_day") return t(BAND_TITLES[kind]);
  return jobsDayText(day ?? today, today);
}

/** Done today is one line until it is opened (`null`: it always shows). */
export type DoneBand = { isOpen: boolean; onToggle: () => void } | null;

function doneAction({ isOpen, onToggle }: NonNullable<DoneBand>): DataTableAction {
  return {
    label: t(isOpen ? "jobs.band.hide" : "jobs.band.show"),
    name: t(isOpen ? "jobs.band.hideDone" : "jobs.band.showDone"),
    onSelect: onToggle,
  };
}

/** The bands in the API's order, today in its parts, each with the numbers of the whole group. */
export function bandsOf(
  page: JobsTablePage,
  today: string,
  done: DoneBand = null,
): DataTableGroup<JobsTableRow>[] {
  const needsYou = page.groups.some((group) => group.day === null);
  const views = jobsGroupViews(page);
  // With nothing else to show there is nothing to make room for.
  const canClose = views.some(({ part }) => part !== "done") ? done : null;
  return views.map((view) => {
    const toggle = view.part === "done" ? canClose : null;
    return {
      id: view.id,
      title: bandTitle(view, today, needsYou),
      total: t("jobs.band.total", { count: view.jobs, total: money(view.totalCents) }),
      ...(toggle && { action: doneAction(toggle) }),
      rows: toggle && !toggle.isOpen ? [] : view.rows,
    };
  });
}

const shortMoney = (cents: number) =>
  formatMoney(cents as Cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true });

export const totalsStrip = ({ totals }: JobsTablePage): DataTableTotals => ({
  items: [
    { label: t("jobs.totals.jobs"), value: String(totals.jobs) },
    { label: t("jobs.totals.total"), value: money(totals.totalCents) },
    { label: t("jobs.totals.paid"), value: money(totals.paidCents), tone: "success" },
    {
      label: t("jobs.totals.unpaid"),
      value: money(totals.unpaidCents),
      ...(totals.unpaidCents > 0 && { tone: "warning" }),
    },
    { label: t("jobs.totals.toDo"), value: money(totals.stillToDoCents) },
  ],
  short: joined(
    [
      t("jobs.totals.short", { count: totals.jobs, paid: shortMoney(totals.paidCents) }),
      totals.unpaidCents > 0
        ? t("jobs.totals.shortUnpaid", { unpaid: shortMoney(totals.unpaidCents) })
        : null,
    ],
    DOT,
  ),
});

/** "Showing 8 of 128 jobs" */
export const shownText = (page: JobsTablePage): string | undefined =>
  page.totals.jobs === page.allJobs
    ? undefined
    : t("jobs.shown", { shown: page.totals.jobs, count: page.allJobs });

/** "8 of 8 jobs from the last 7 days" */
export const heldText = (page: JobsTablePage, date: DateFilter | null): string =>
  t(date && !isDaySpan(date) ? `jobs.held.${date}` : "jobs.held", {
    held: page.items.length,
    count: page.totals.jobs,
  });

/** "40 min", "1 h 5 min", "2 days" */
export function spanText(minutes: number): string {
  const { unit, values } = spanOf(minutes);
  return t(`jobs.span.${unit}`, values);
}

export const spanSince = (at: string, now: Date): string => spanText(minutesSince(at, now));

/** How soon a job with no tech starts today; null when there is no hurry to show. */
function soonText(job: JobsTableRow, today: string, now: Date): string | null {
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
  if (job.imported) {
    // The file has a day and no time (B856).
    const day = jobsDayText(job.day, today);
    const tag = t("jobs.imported.tag");
    return { cell: { top: day, bottom: tag }, short: `${day}${DOT}${tag}`, late: false };
  }
  const time = formatTime(job.start, { locale: DEFAULT_LOCALE, timeZone });
  const date = job.day === today ? null : jobsDayText(job.day, today);
  const note = lateNote(job, now);
  const late = note?.kind === "late";
  const hurry = late
    ? t("jobs.when.late", { time: spanSince(note.since, now) })
    : soonText(job, today, now);
  // Before the start a long drive is only on the way, not late (B482).
  const driving =
    note?.kind === "on_the_way"
      ? t("status.on_the_way_for", { time: spanSince(note.since, now) })
      : null;
  // A group is headed by its day, so there is room for the day it was planned for.
  const original = originalText(job, timeZone);
  // Its band says the day, except in Needs you, which has jobs of many days.
  const dayWords = job.needsYou ? (date ?? t("jobs.band.today")) : null;
  const line = original ?? joined([joined([dayWords, hurry], ", ") || null, driving], DOT);
  const shortLine = joined([joined([date, hurry], ", ") || null, driving, original], DOT);
  return {
    cell: { top: time, ...(line && { bottom: line }), ...(late && { tone: "error" }) },
    short: shortLine ? `${time}${DOT}${shortLine}` : time,
    late,
  };
}

/** The customer over the job; with no name (or no `customer.view`), the job type and number. */
export function customerText(job: JobsTableRow): DataTableTextProps {
  const address = job.address && shortAddress(job.address);
  if (job.customerName) {
    return { top: job.customerName, bottom: joined([job.jobType.name, address], DOT) };
  }
  return { top: jobTitle(job), ...(address && { bottom: address }) };
}

/** The tech's name, or the gray words when there is none. */
export function techText(job: JobsTableRow): { name: string } | { none: string } {
  const name = jobTechName(job);
  if (name !== null) return { name };
  const closed = job.status === "done" || job.status === "canceled";
  return { none: t(closed ? "jobs.none" : "jobs.noTechYet") };
}

type StatusBadge = StatusDot & { words: string };

/** A job's status word and dot, in the table and every drawer (B481). */
export const headStatus = (job: Pick<JobsTableRow, "status">): StatusBadge => ({
  words: t(`status.${statusWord(job.status)}`),
  ...statusDot(job.status),
});

export function statusText(job: JobsTableRow): StatusBadge {
  const status = headStatus(job);
  return { ...status, words: joined([status.words, job.urgent ? t("jobs.urgent") : null], DOT) };
}

/** The waiting estimate when the list is of those (B594); then what is still owed, whatever the status;
 * else an open job's quote, what a done one was paid with its tax, and no charge for a canceled one. */
export function amountText(job: JobsTableRow): DataTableTextProps {
  if (job.waitingEstimateCents !== undefined) {
    return { top: money(job.waitingEstimateCents), bottom: t("jobs.amount.estimate") };
  }
  const owed = owedOn(job);
  if (owed) {
    return {
      top: owed.cents === null ? t("jobs.money.noPrice") : money(owed.cents),
      bottom: t("jobs.amount.unpaid"),
      tone: "warning",
    };
  }
  if (job.status === "canceled") return { top: t("jobs.amount.noCharge"), muted: true };
  const done = job.status === "done";
  const cents = done ? paidCents(job) : job.quotedPriceCents;
  if (cents === null) return { top: t("jobs.none"), muted: true };
  // Only what is paid is said: any other open price is what was quoted.
  return { top: money(cents), ...(done && { bottom: t("jobs.amount.paid") }) };
}

/** Who a row is about, in the names of its buttons. */
const rowName = (job: JobsTableRow): string => job.customerName ?? jobTitle(job);

export const openLabel = (job: JobsTableRow): string => t("jobs.open", { name: rowName(job) });

/** What the row's buttons do. */
export interface RowActs {
  canAssign: boolean;
  onAssign: (jobId: string) => void;
  onMarkPaid: (job: JobsTableRow) => void;
}

/** The row's one button: what its reason asks for, else Mark paid when the customer still owes. */
export const rowButton = (job: JobsTableRow, acts: RowActs): DataTableAction | null =>
  reasonButton(job, acts) ?? payButton(job, acts);

function payButton(job: JobsTableRow, { onMarkPaid }: RowActs): DataTableAction | null {
  if (!owedOn(job)) return null;
  return {
    label: t("jobs.button.markPaid"),
    name: t("jobs.button.markPaidFor", { name: rowName(job) }),
    onSelect: () => onMarkPaid(job),
  };
}

/** Assign a tech, or call the one who is late or didn't close the job. */
function reasonButton(job: JobsTableRow, { canAssign, onAssign }: RowActs): DataTableAction | null {
  if (job.needsYou === "no_tech") {
    if (!canAssign) return null;
    return {
      label: t("jobs.button.assign"),
      name: t("jobs.button.assignTo", { name: rowName(job) }),
      onSelect: () => onAssign(job.id),
    };
  }
  if (job.needsYou === null || !job.techPhone) return null;
  return callTech({ name: job.techName, phone: job.techPhone }, rowName(job));
}

/** "Call Carlos", named with the job it is about. */
export function callTech(tech: { name: string | null; phone: string }, about: string) {
  const label = t("jobs.button.call", { name: firstNameOf(tech.name) || personName(null) });
  return {
    label,
    name: t("jobs.button.callAbout", { button: label, name: about }),
    href: callUrl(tech.phone),
  };
}
