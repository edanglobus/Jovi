// What every Insights page shares (F9, F12, B106): number and month words, differences, the export
// ask and its banner, the page state. The API decides every number (B26) and the file (B27). The
// words of Insights and one tech's page are in owner.ts (B460).
// Spec: agent-os/specs/2026-12-15-0555-web-insights
import {
  type BusinessActions,
  type Cents,
  EXPORT_MAX_BUILDING,
  EXPORT_MAX_JOBS,
  formatMoney,
  type JobFilters,
  type JobsExport,
  type MonthInsights,
  type MonthNumbers,
  monthBounds,
  monthChoices,
  type SavedExport,
} from "@jovi/shared";
import { t } from "../../i18n";
import { pageState, type QueryView } from "../ui";

// One locale for money and months until the web picks one per user.
const LOCALE = "en-US";

/** Against last month: good news is green, bad news red, no news gray. */
export type StatChange = { text: string; news: "good" | "bad" | "none" };

/** The color of the news in `@jovi/ui/web`; none for no news. */
export const newsTone = (news: StatChange["news"] | undefined) =>
  news === "good" || news === "bad" ? news : undefined;

export interface InsightTile {
  key: keyof MonthNumbers;
  label: string;
  value: string;
  /** Against last month; null when either month has no value. */
  change: StatChange | null;
}

// "percent": change in percent of the month before; "money": in whole dollars; "rate": in points.
export type NumberKind = "percent" | "money" | "count" | "rate";

// The design shows whole dollars on tiles.
const wholeDollars = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const dollars = (cents: number) => wholeDollars.format(cents / 100);
const rate = (basisPoints: number) => `${(basisPoints / 100).toFixed(1)}%`;
const show = (kind: NumberKind, value: number) =>
  kind === "rate" ? rate(value) : kind === "count" ? String(value) : dollars(value);

/** One number as the tiles and the compare cards show it; "—" for none. */
export const showNumber = (kind: NumberKind, value: number | null) =>
  value === null ? t("insights.noValue") : show(kind, value);

/** The five numbers in design order: Revenue, Business profit, Jobs, Avg. ticket, Cancel rate. */
export const numberRows = (): { key: keyof MonthNumbers; label: string; kind: NumberKind }[] => [
  { key: "revenueCents", label: t("insights.revenue"), kind: "percent" },
  { key: "businessProfitCents", label: t("insights.businessProfit"), kind: "percent" },
  { key: "jobsDone", label: t("insights.jobs"), kind: "count" },
  { key: "averageCents", label: t("insights.avgTicket"), kind: "money" },
  { key: "cancelRateBasisPoints", label: t("insights.cancelRate"), kind: "rate" },
];

const MONTH_FORMS = {
  long: { month: "long", year: "numeric" },
  monthOnly: { month: "long" },
  short: { month: "short" },
  shortYear: { month: "short", year: "numeric" },
} as const;

/** "October 2026", "October", "Oct" or "Oct 2026" for "2026-10". Months are labels, so no time zone shift. */
export const monthName = (month: string, form: keyof typeof MONTH_FORMS = "long") =>
  new Intl.DateTimeFormat(LOCALE, { ...MONTH_FORMS[form], timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );

/** The month before (yyyy-mm): the month picker's second entry. */
export const monthBefore = (month: string) => monthChoices(month)[1] as string;

/** How one number moved between two months: the amount (no sign), which way, good or bad. */
export type Difference = { amount: string; way: "up" | "down" | "same"; news: StatChange["news"] };

/**
 * The one difference rule of the This month tiles and the compare Difference card. None when
 * either value is missing or a percent has nothing to compare with.
 */
export function difference(
  kind: NumberKind,
  now: number | null,
  before: number | null,
): Difference | null {
  if (now === null || before === null) return null;
  if (kind === "percent" && before === 0) return null;
  const diff = now - before;
  if (diff === 0) return { amount: "", way: "same", news: "none" };
  const amount =
    kind === "percent"
      ? `${Math.round((Math.abs(diff) / before) * 100)}%`
      : kind === "rate"
        ? t("insights.points", { points: (Math.abs(diff) / 100).toFixed(1) })
        : show(kind, Math.abs(diff));
  const up = diff > 0;
  // A rise in cancel rate is bad news.
  const good = kind === "rate" ? !up : up;
  return { amount, way: up ? "up" : "down", news: good ? "good" : "bad" };
}

/** The tile's line against last month, e.g. "↑ 12% vs Oct". */
function tileChange(kind: NumberKind, change: Difference | null, vs: string): StatChange | null {
  if (change === null) return null;
  if (change.way === "same") return { text: t("insights.same", { month: vs }), news: "none" };
  const up = change.way === "up";
  const key =
    kind === "percent"
      ? up
        ? "insights.upVs"
        : "insights.downVs"
      : up
        ? "insights.up"
        : "insights.down";
  return { text: t(key, { amount: change.amount, month: vs }), news: change.news };
}

/** Five tiles in design order: Revenue, Business profit, Jobs, Avg. ticket, Cancel rate. */
export function insightTiles(month: MonthInsights): InsightTile[] {
  const vs = monthName(monthBefore(month.month), "short");
  return numberRows().map(({ key, label, kind }) => {
    const now = month.current[key];
    return {
      key,
      label,
      value: showNumber(kind, now),
      change: tileChange(kind, difference(kind, now, month.previous[key]), vs),
    };
  });
}

// Months in the URL are yyyy-mm.
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export const isMonth = (value: unknown): value is string =>
  typeof value === "string" && MONTH.test(value);

/** The `/insights` route's search: `month` only when it is a yyyy-mm month (B189). */
export const insightsSearch = (search: Record<string, unknown>): { month?: string } =>
  isMonth(search.month) ? { month: search.month } : {};

/** This month at one month, e.g. "/insights?month=2026-11". */
export const insightsHref = (month: string) => `/insights?month=${month}`;

/** The call's query: with no month picked the API answers the business's current month. */
export const insightsQuery = (businessId: string, month: string | null) =>
  month === null ? { businessId } : { businessId, month };

/**
 * The export ask: the month's done and canceled jobs, as the phone's month list (B27); on a tech's
 * page only theirs (B460).
 */
export const exportBody = (
  businessId: string,
  month: { month: string; timeZone: string },
  techId: string | null = null,
): JobFilters => ({
  businessId,
  ...monthBounds(month.month, month.timeZone),
  statuses: ["done", "canceled"],
  ...(techId !== null && { techIds: [techId] }),
});

/** A count as people read it: "1,204". `count` picks the plural form, `jobs` is shown. */
export const jobCount = (jobs: number) => ({ count: jobs, jobs: jobs.toLocaleString(LOCALE) });

/** "Servlex · Nov 2026 · 142 jobs.xlsx", the phone's file name. */
export const exportFileName = (month: string, jobs: number) =>
  t("insights.fileName", { month: monthName(month, "shortYear"), ...jobCount(jobs) });

/**
 * Export to Excel shows only with `export.run` and `job.view_all` in the business: the export
 * reads jobs by job view-all, so its totals match the screen (8.6, v0-acceptance F12).
 */
export const mayExport = (businesses: BusinessActions, businessId: string | null) => {
  const actions = businessId ? (businesses[businessId] ?? []) : [];
  return actions.includes("export.run") && actions.includes("job.view_all");
};

/** How often a queued export's state is asked while the tab shows (B303). */
export const EXPORT_POLL_MS = 10_000;

export type ExportBanner = {
  type: "success" | "error" | "info";
  title: string;
  body: string;
  retry: boolean;
};

/**
 * The banner after an export: done (the file's own count and total), too large, or failed. Too
 * large names EXPORT_MAX_JOBS: an instant 422 of a job list is queued instead (B312), so only the
 * queue's or Compare's 422 reaches here.
 */
export function exportBanner(
  run: { answer: JobsExport | undefined; errorCode: string | null },
  businessId: string,
): ExportBanner | null {
  if (run.errorCode === "export_too_large") {
    const max = EXPORT_MAX_JOBS.toLocaleString(LOCALE);
    return {
      type: "error",
      title: t("insights.tooLarge"),
      body: t("insights.tooLargeBody", { max }),
      retry: false,
    };
  }
  if (run.errorCode === "too_many_exports") {
    return {
      type: "error",
      title: t("insights.tooManyExports", { max: EXPORT_MAX_BUILDING }),
      body: t("insights.tooManyExportsBody"),
      retry: false,
    };
  }
  if (run.errorCode !== null) {
    return {
      type: "error",
      title: t("insights.exportFailed"),
      body: t("insights.exportFailedBody"),
      retry: true,
    };
  }
  if (!run.answer) return null;
  const cents = run.answer.totals
    .filter((line) => line.businessId === businessId)
    .reduce((sum, line) => sum + line.amountCents, 0);
  return {
    type: "success",
    title: t("insights.exported", {
      ...jobCount(run.answer.jobs),
      total: formatMoney(cents as Cents, LOCALE),
    }),
    body: t("insights.exportedBody"),
    retry: false,
  };
}

/** The banner of a queued export: building, or didn't finish (new id on Try again); none once ready. */
export function queuedBanner(saved: Pick<SavedExport, "state" | "jobs">): ExportBanner | null {
  if (saved.state === "building") {
    return {
      type: "info",
      title: t("insights.building", jobCount(saved.jobs)),
      body: t("insights.buildingBody"),
      retry: false,
    };
  }
  if (saved.state === "ready") return null;
  return {
    type: "error",
    title: t("insights.notFinished"),
    body: t("insights.notFinishedBody"),
    retry: true,
  };
}

export type InsightsState =
  | "no_access"
  | "loading"
  | "error"
  | "empty"
  | "offline"
  | "stale"
  | "ready";

// Access gone: the held numbers must not show.
const GONE = new Set(["permission_denied", "not_found"]);

/** Which state the page shows. A failed reload keeps the numbers, unless access is gone. */
export function insightsState(businessId: string | null, query: QueryView): InsightsState {
  if (businessId === null) return "no_access";
  if (query.errorCode !== null && GONE.has(query.errorCode)) return "error";
  const state = pageState(query);
  if (state === "error" && query.hasData) return "stale";
  return state;
}
