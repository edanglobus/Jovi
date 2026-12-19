// The owner web's jobs table (F10, design web 03 Jobs list): quick views, filters, search text
// and paging turned into one search body, the date presets in the business time zone, row words
// and page states. The API finds and counts the jobs; this only asks and shows.
// Spec: agent-os/specs/2026-12-15-0030-web-jobs-table
import {
  addDays,
  businessClock,
  businessTimeToUtc,
  type Cents,
  DEFAULT_LOCALE,
  formatMoney,
  type JobListItem,
  type JobSearch,
  type JobSearchPage,
  type JobStatus,
  type PaymentMethod,
  weekStart,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import {
  type JobsDrill,
  type PageState,
  pageState,
  type QueryView,
  searchText,
  type ZoneState,
} from "../ui";
import { drillBody } from "./drill";

/** Jobs per page (spec: 25, server paging). */
export const JOBS_PAGE_SIZE = 25;

/** The job's tech words: the name, "Removed person" when the id stays without a name, else null. */
export const jobTechName = (job: Pick<JobListItem, "techId" | "techName">): string | null =>
  job.techId ? personName(job.techName) : null;

export type QuickView = "all" | "dispatch" | "moving" | "paid";
export type StatusChoice = "open" | "done" | "canceled";
export type DatePreset = "this_week" | "this_month" | "last_month";

export const QUICK_VIEWS: readonly QuickView[] = ["all", "dispatch", "moving", "paid"];
export const STATUS_CHOICES: readonly StatusChoice[] = ["open", "done", "canceled"];
// The shared filter sheet's presets (no "Today": not in the approved design).
export const DATE_PRESETS: readonly DatePreset[] = ["this_week", "this_month", "last_month"];

const QUICK_STATUSES: Record<QuickView, JobStatus[] | undefined> = {
  all: undefined,
  dispatch: ["new", "offered"],
  moving: ["accepted", "on_the_way", "arrived"],
  paid: ["done"],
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
  date: DatePreset | null;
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
export const withDate = (filters: JobFilters, date: DatePreset | null): JobFilters => ({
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
  if (preset === "this_week") return { from: weekStart(today), to: addDays(weekStart(today), 7) };
  const month = monthStart(today);
  if (preset === "this_month") return { from: month, to: nextMonth(month) };
  return { from: previousMonth(month), to: month };
}

/** A preset as UTC times from the business midnights (never the browser's). */
export function dateRange(
  preset: DatePreset,
  now: Date,
  timeZone: string,
): { from: string; to: string } {
  const days = presetDays(preset, businessClock(now, timeZone).day);
  const utc = (day: string) => businessTimeToUtc(day, 0, timeZone).toISOString();
  return { from: utc(days.from), to: utc(days.to) };
}

/** The search body: only the parts that are on, so the route sees no empty filter. */
export function searchBody(ask: {
  businessId: string;
  filters: JobFilters;
  q: string | undefined;
  cursor: string | undefined;
  now: Date;
  timeZone: string;
  /** B266: a This month drill from the URL. Its one value wins over a pick of the same filter. */
  drill?: JobsDrill | null;
}): JobSearch {
  const { filters } = ask;
  const statuses = statusesOf(filters);
  return {
    businessId: ask.businessId,
    limit: JOBS_PAGE_SIZE,
    ...(ask.cursor && { cursor: ask.cursor }),
    ...(ask.q && { q: ask.q }),
    ...(statuses && { statuses }),
    ...(filters.techIds.length > 0 && { techIds: filters.techIds }),
    ...(filters.payments.length > 0 && { paymentMethods: filters.payments }),
    ...(filters.date && dateRange(filters.date, ask.now, ask.timeZone)),
    ...(ask.drill && drillBody(ask.drill, ask.timeZone)),
  };
}

/** The business's count and done total (the route answers one per business). */
export function totalsOf(page: JobSearchPage | undefined): { jobs: number; amountCents: number } {
  const totals = page?.totals[0];
  return { jobs: totals?.jobs ?? 0, amountCents: totals?.amountCents ?? 0 };
}

/** "12 jobs · $2,980.00 total" */
export const countText = (page: JobSearchPage | undefined): string => {
  const totals = totalsOf(page);
  return t("jobs.count", {
    count: totals.jobs,
    total: formatMoney(totals.amountCents as Cents),
  });
};

/** "Showing 26–40 of 40 jobs" for page `pageNumber` (1 based). */
export function showingText(page: JobSearchPage, pageNumber: number): string {
  const from = (pageNumber - 1) * JOBS_PAGE_SIZE + 1;
  return t("jobs.showing", {
    from,
    to: from + page.items.length - 1,
    count: totalsOf(page).jobs,
  });
}

/** The job number in the Job column (design web 03, issue 150). */
export const numberText = (job: { number: number }): string =>
  t("jobs.number", { number: job.number });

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

/** A done job's amount, else "—". */
export const totalText = (job: { status: JobStatus; amountCents: number | null }): string =>
  job.status === "done" && job.amountCents !== null
    ? formatMoney(job.amountCents as Cents)
    : t("jobs.none");

/** The page's states: the shared ones, a held list after a failed reload, and no business. */
export type JobsPageState = PageState | "stale" | "no_access";

const lostAccess = (errorCode: string | null) =>
  errorCode === "not_found" || errorCode === "permission_denied";

/**
 * Which state the page shows. Loading until the business time zone is known, the error state
 * when it can't be read. A failed reload keeps the held list (offline banner for no connection,
 * stale banner for any other failure), unless access is gone (403, 404).
 */
export function jobsState(query: QueryView, zone: ZoneState = "known"): JobsPageState {
  if (zone === "failed") return "error";
  if (zone === "loading") return "loading";
  if (lostAccess(query.errorCode)) return "error";
  const state = pageState(query);
  return state === "error" && query.hasData ? "stale" : state;
}
