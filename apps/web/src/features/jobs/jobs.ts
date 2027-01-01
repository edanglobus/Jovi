// The owner web's jobs table (F10): views, filters, search text and paging turned into one search
// body, the date presets in the business time zone, and page states. The API finds, orders and
// counts the jobs; this only asks. Row and band words are in table.ts.
// Specs: agent-os/specs/2026-12-15-0030-web-jobs-table, 2026-12-22-2006-web-jobs-v4
import {
  addDays,
  businessClock,
  businessTimeToUtc,
  type Cents,
  DEFAULT_LOCALE,
  formatDate,
  formatMoney,
  formatTime,
  type JobListItem,
  type JobStatus,
  type JobsTableSearch,
  type PaymentMethod,
  weekStart,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { heldState, type PageState, type QueryView, searchText, type ZoneState } from "../ui";
import { drillBody, type PageDrill } from "./drill";

/** Jobs per page (spec: 25, server paging). */
export const JOBS_PAGE_SIZE = 25;
/** The most rows one ask may bring (the contract's `limit`). */
const MAX_ROWS_ASKED = 100;

/** Older jobs past Last 7 days: the rows held and one more page, so the list doesn't shrink. */
export const olderLimit = (held: number): number => Math.min(held + JOBS_PAGE_SIZE, MAX_ROWS_ASKED);

/**
 * The job's tech words: the name, "Removed person" when the id stays without a name, else null.
 * An imported job has only the name its file has (B856).
 */
export const jobTechName = (job: Pick<JobListItem, "techId" | "techName">): string | null =>
  job.techId ? personName(job.techName) : job.techName;

/** "Dani" of "Dani Reyes", for a sentence about the tech; null when the job has none. */
export const techFirstName = (job: Pick<JobListItem, "techId" | "techName">): string | null =>
  job.techId ? personName(job.techName?.trim().split(/\s+/)[0]) : null;

export type QuickView = "all" | "needs_you" | "moving" | "unpaid" | "canceled";
export type StatusChoice = "open" | "done" | "canceled";
export type DatePreset = "last_7_days" | "this_week" | "this_month" | "last_month";
/** A preset, or Last 7 days without its start: what Show older jobs asks once those days end. */
export type DateFilter = DatePreset | "up_to_today" | DaySpan;
/** Days the person picked, both in it. */
export type DaySpan = { from: string; to: string };
export const isDaySpan = (date: DateFilter | null): date is DaySpan =>
  typeof date === "object" && date !== null;

export const QUICK_VIEWS: readonly QuickView[] = [
  "all",
  "needs_you",
  "moving",
  "unpaid",
  "canceled",
];
export const STATUS_CHOICES: readonly StatusChoice[] = ["open", "done", "canceled"];
// The shared filter sheet's presets (no "Today": not in the approved design).
export const DATE_PRESETS: readonly DatePreset[] = [
  "last_7_days",
  "this_week",
  "this_month",
  "last_month",
];

const QUICK_STATUSES: Record<QuickView, JobStatus[] | undefined> = {
  all: undefined,
  // Not a status: the API decides who needs you (`needsYou` in the body).
  needs_you: undefined,
  moving: ["on_the_way", "arrived"],
  // Not a status either: a job owes money done, open or canceled (`unpaid` in the body).
  unpaid: undefined,
  canceled: ["canceled"],
};

// Open is every status before close, as the search route (B24).
const CHOICE_STATUSES: Record<StatusChoice, JobStatus[]> = {
  open: ["new", "offered", "accepted", "on_the_way", "arrived"],
  done: ["done"],
  canceled: ["canceled"],
};

/** What the owner picked. A quick view and a Status choice never hold together. */
export type JobFilters = {
  view: QuickView | null;
  status: StatusChoice | null;
  date: DateFilter | null;
  techIds: string[];
  payments: PaymentMethod[];
};

export const NO_FILTERS: JobFilters = {
  view: "all",
  status: null,
  date: null,
  techIds: [],
  payments: [],
};

/** Picking a quick view drops the Status choice. */
export const withView = (filters: JobFilters, view: QuickView): JobFilters => ({
  ...filters,
  view,
  status: null,
});

/** Picking a Status choice drops the quick view; picking it again goes back to All jobs. */
export const withStatus = (filters: JobFilters, status: StatusChoice): JobFilters =>
  filters.status === status
    ? { ...filters, view: "all", status: null }
    : { ...filters, view: null, status };

/** One date preset at a time; picking it again turns it off. */
export const withDate = (filters: JobFilters, date: DateFilter | null): JobFilters => ({
  ...filters,
  date: filters.date === date ? null : date,
});

const toggled = <T>(list: readonly T[], one: T): T[] =>
  list.includes(one) ? list.filter((item) => item !== one) : [...list, one];

export const withTech = (filters: JobFilters, techId: string): JobFilters => ({
  ...filters,
  techIds: toggled(filters.techIds, techId),
});

export const withPayment = (filters: JobFilters, payment: PaymentMethod): JobFilters => ({
  ...filters,
  payments: toggled(filters.payments, payment),
});

/** A filter or search text that is sent is on (the empty state offers Clear filters). */
export const filtersOn = (filters: JobFilters, search: string): boolean =>
  searchText(search) !== undefined ||
  filters.view !== "all" ||
  filters.date !== null ||
  filters.techIds.length > 0 ||
  filters.payments.length > 0;

/** The Unpaid view with nothing else on, so an empty list means that nobody owes anything. */
export const isOnlyUnpaid = (filters: JobFilters, search: string): boolean =>
  filters.view === "unpaid" && !filtersOn({ ...filters, view: "all" }, search);

/** The statuses a quick view or Status choice asks; undefined asks every status. */
export function statusesOf(filters: JobFilters): JobStatus[] | undefined {
  if (filters.view) return QUICK_STATUSES[filters.view];
  return filters.status ? CHOICE_STATUSES[filters.status] : undefined;
}

const monthStart = (day: string) => `${day.slice(0, 8)}01`;
const nextMonth = (first: string) => monthStart(addDays(first, 32));
const previousMonth = (first: string) => monthStart(addDays(first, -1));

/** The business days a preset covers, `to` not included (week Monday to Sunday). */
function presetDays(preset: DatePreset, today: string): { from: string; to: string } {
  if (preset === "last_7_days") return { from: addDays(today, -6), to: addDays(today, 1) };
  if (preset === "this_week") return { from: weekStart(today), to: addDays(weekStart(today), 7) };
  const month = monthStart(today);
  if (preset === "this_month") return { from: month, to: nextMonth(month) };
  return { from: previousMonth(month), to: month };
}

function utcDays({ from, to }: { from: string; to: string }, timeZone: string) {
  const utc = (day: string) => businessTimeToUtc(day, 0, timeZone).toISOString();
  return { from: utc(from), to: utc(to) };
}

/** A preset as UTC times from the business midnights (never the browser's). */
export function dateRange(
  preset: DatePreset,
  now: Date,
  timeZone: string,
): { from: string; to: string } {
  return utcDays(presetDays(preset, businessClock(now, timeZone).day), timeZone);
}

/** "December 14", with no time zone to move it. */
const dayWords = (day: string, month: "long" | "short", isYearShown: boolean) =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone: "UTC",
    month,
    day: "numeric",
    ...(isYearShown && { year: "numeric" }),
  }).format(new Date(`${day}T12:00:00Z`));

/** "December 14 to 20", "Dec 28 to Jan 3", "Dec 28, 2026 to Jan 3, 2027"; one day is that day. */
function spanWords({ from, to }: DaySpan, month: "long" | "short") {
  const isYearShown = from.slice(0, 4) !== to.slice(0, 4);
  return {
    from: dayWords(from, month, isYearShown),
    to:
      from.slice(0, 7) === to.slice(0, 7)
        ? String(Number(to.slice(8)))
        : dayWords(to, month, isYearShown),
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** "December 14 to 20, 7 days" */
export const daySpanText = (span: DaySpan): string =>
  t("jobs.filter.days", {
    ...spanWords(span, "long"),
    count: Math.round((Date.parse(span.to) - Date.parse(span.from)) / DAY_MS) + 1,
  });

/** On its chip: "This week", "Dec 14 to 20". */
export function dateText(date: DateFilter): string {
  if (!isDaySpan(date)) return t(`jobs.date.${date}`);
  const words = spanWords(date, "short");
  return date.from === date.to ? words.from : t("jobs.filter.span", words);
}

/** The times a date filter asks. The API lists the days ahead before earlier ones, so older jobs
 * keep the end of Last 7 days: they follow right after it. */
function dateBody(date: DateFilter, now: Date, timeZone: string): { from?: string; to: string } {
  if (isDaySpan(date)) return utcDays({ from: date.from, to: addDays(date.to, 1) }, timeZone);
  if (date !== "up_to_today") return dateRange(date, now, timeZone);
  return { to: dateRange("last_7_days", now, timeZone).to };
}

/** The search body: only the parts that are on, so the route sees no empty filter. */
export function searchBody(ask: {
  businessId: string;
  filters: JobFilters;
  q: string | undefined;
  cursor: string | undefined;
  now: Date;
  timeZone: string;
  /** B266: a drill from the URL. Its one value wins over a pick of the same filter. */
  drill?: PageDrill | null;
  /** Rows to ask for, when not one page (`olderLimit`). */
  limit?: number;
}): JobsTableSearch {
  const { filters } = ask;
  const statuses = statusesOf(filters);
  return {
    businessId: ask.businessId,
    limit: ask.limit ?? JOBS_PAGE_SIZE,
    withUnpaid: true,
    ...(ask.cursor && { cursor: ask.cursor }),
    ...(ask.q && { q: ask.q }),
    ...(filters.view === "needs_you" && { needsYou: true as const }),
    ...(filters.view === "unpaid" && { unpaid: true as const }),
    ...(statuses && { statuses }),
    ...(filters.techIds.length > 0 && { techIds: filters.techIds }),
    ...(filters.payments.length > 0 && { paymentMethods: filters.payments }),
    ...(filters.date && dateBody(filters.date, ask.now, ask.timeZone)),
    ...(ask.drill && drillBody(ask.drill, ask.timeZone)),
  };
}

/** "Water heater repair · " and the job number: the drawer title. */
export const jobTitle = (job: Pick<JobListItem, "number" | "jobType">): string =>
  t("jobs.rowTitle", { type: job.jobType.name, number: job.number });

/** "Dec 15, 9:30 PM" in the business time zone, whatever the browser's. */
export const shortDateTime = (at: string, timeZone: string): string =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(at));

const isToday = (at: string, timeZone: string, now: Date): boolean =>
  businessClock(new Date(at), timeZone).day === businessClock(now, timeZone).day;

const clockTime = (at: string, timeZone: string) =>
  formatTime(at, { locale: DEFAULT_LOCALE, timeZone });

/** "Originally Dec 27" on a job that was done before its planned day (B627), else null. */
export const originalText = (
  { plannedStart }: Pick<JobListItem, "plannedStart">,
  timeZone: string,
): string | null =>
  plannedStart ? t("jobs.originally", { date: monthDay(plannedStart, timeZone) }) : null;

/** "Dec 24" */
export const monthDay = (at: string, timeZone: string): string =>
  formatDate(at, { locale: DEFAULT_LOCALE, timeZone, show: "monthDay" });

/** "Today, 3:00 PM", else "Dec 12, 10:00 AM". */
export const dayTime = (at: string, timeZone: string, now: Date): string =>
  isToday(at, timeZone, now)
    ? t("jobs.when.today", { time: clockTime(at, timeZone) })
    : shortDateTime(at, timeZone);

/** "3:00 PM" when it is today, else "Dec 12, 10:00 AM". */
export const timeOrDay = (at: string, timeZone: string, now: Date): string =>
  isToday(at, timeZone, now) ? clockTime(at, timeZone) : shortDateTime(at, timeZone);

/** A done job's amount, else "—". */
export const totalText = (job: { status: JobStatus; amountCents: number | null }): string =>
  job.status === "done" && job.amountCents !== null
    ? formatMoney(job.amountCents as Cents)
    : t("jobs.none");

/** The page's states: the shared ones, a held list after a failed reload, and no business. */
export type JobsPageState = PageState | "stale" | "no_access";

/**
 * Which state the page shows. Loading until the business time zone is known, the error state
 * when it can't be read. A failed reload keeps the held list (offline banner for no connection,
 * stale banner for any other failure), unless access is gone (403, 404).
 */
export function jobsState(query: QueryView, zone: ZoneState = "known"): JobsPageState {
  if (zone === "failed") return "error";
  if (zone === "loading") return "loading";
  return heldState(query);
}
