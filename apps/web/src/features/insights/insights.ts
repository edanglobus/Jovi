// This month on web (F9, F12, B106). The API decides every number (B26) and the file (B27); this
// turns them into tiles, offers months, builds the export ask and picks the page state.
// Spec: agent-os/specs/2026-12-15-0555-web-insights
import {
  type BusinessActions,
  type Cents,
  EXPORT_MAX_JOBS,
  formatMoney,
  type JobFilters,
  type JobsExport,
  type MonthInsights,
  type MonthNumbers,
  monthBounds,
  monthChoices,
} from "@jovi/shared";
import { t } from "../../i18n";
import { pageState, type QueryView, type StatChange } from "../ui";

// One locale for money and months until the web picks one per user.
const LOCALE = "en-US";

export interface InsightTile {
  key: keyof MonthNumbers;
  label: string;
  value: string;
  /** Against last month; null when either month has no value. */
  change: StatChange | null;
}

// "percent": change in percent of last month; "money": in whole dollars; "rate": in points.
type Kind = "percent" | "money" | "count" | "rate";

// The design shows whole dollars on tiles.
const wholeDollars = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const dollars = (cents: number) => wholeDollars.format(cents / 100);
const rate = (basisPoints: number) => `${(basisPoints / 100).toFixed(1)}%`;
const show = (kind: Kind, value: number) =>
  kind === "rate" ? rate(value) : kind === "count" ? String(value) : dollars(value);

const MONTH_FORMS = {
  long: { month: "long", year: "numeric" },
  short: { month: "short" },
  shortYear: { month: "short", year: "numeric" },
} as const;

/** "October 2026", "Oct" or "Oct 2026" for "2026-10". Months are labels, so no time zone shift. */
export const monthName = (month: string, form: keyof typeof MONTH_FORMS = "long") =>
  new Intl.DateTimeFormat(LOCALE, { ...MONTH_FORMS[form], timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );

// The month picker's second entry is the month before.
const monthBefore = (month: string) => monthChoices(month)[1] as string;

function changeOf(kind: Kind, now: number | null, before: number | null, vs: string) {
  if (now === null || before === null) return null;
  if (kind === "percent" && before === 0) return null;
  const diff = now - before;
  if (diff === 0) return { text: t("insights.same", { month: vs }), news: "none" } as StatChange;
  const amount =
    kind === "percent"
      ? `${Math.round((Math.abs(diff) / before) * 100)}%`
      : kind === "rate"
        ? t("insights.points", { points: (Math.abs(diff) / 100).toFixed(1) })
        : show(kind, Math.abs(diff));
  const up = diff > 0;
  const key =
    kind === "percent"
      ? up
        ? "insights.upVs"
        : "insights.downVs"
      : up
        ? "insights.up"
        : "insights.down";
  // A rise in cancel rate is bad news.
  const good = kind === "rate" ? !up : up;
  return { text: t(key, { amount, month: vs }), news: good ? "good" : "bad" } as StatChange;
}

/** Five tiles in design order: Revenue, Business profit, Jobs, Avg. ticket, Cancel rate. */
export function insightTiles(month: MonthInsights): InsightTile[] {
  const vs = monthName(monthBefore(month.month), "short");
  const rows: { key: keyof MonthNumbers; label: string; kind: Kind }[] = [
    { key: "revenueCents", label: t("insights.revenue"), kind: "percent" },
    { key: "businessProfitCents", label: t("insights.businessProfit"), kind: "percent" },
    { key: "jobsDone", label: t("insights.jobs"), kind: "count" },
    { key: "averageCents", label: t("insights.avgTicket"), kind: "money" },
    { key: "cancelRateBasisPoints", label: t("insights.cancelRate"), kind: "rate" },
  ];
  return rows.map(({ key, label, kind }) => {
    const now = month.current[key];
    return {
      key,
      label,
      value: now === null ? t("insights.noValue") : show(kind, now),
      change: changeOf(kind, now, month.previous[key], vs),
    };
  });
}

/** No job done or canceled in the month (07 Empty). */
export const isEmptyMonth = (month: MonthInsights) =>
  month.current.jobsDone === 0 && month.current.jobsCanceled === 0;

/** The call's query: with no month picked the API answers the business's current month. */
export const insightsQuery = (businessId: string, month: string | null) =>
  month === null ? { businessId } : { businessId, month };

/** The export ask: the month's done and canceled jobs, as the phone's month list (B27). */
export const exportBody = (businessId: string, month: MonthInsights): JobFilters => ({
  businessId,
  ...monthBounds(month.month, month.timeZone),
  statuses: ["done", "canceled"],
});

/** "Jovi · Nov 2026 · 142 jobs.xlsx", the phone's file name. */
export const exportFileName = (month: string, jobs: number) =>
  t("insights.fileName", { month: monthName(month, "shortYear"), count: jobs });

/**
 * Export to Excel shows only with `export.run` and `job.view_all` in the business: the export
 * reads jobs by job view-all, so its totals match the screen (8.6, v0-acceptance F12).
 */
export const mayExport = (businesses: BusinessActions, businessId: string | null) => {
  const actions = businessId ? (businesses[businessId] ?? []) : [];
  return actions.includes("export.run") && actions.includes("job.view_all");
};

export type ExportBanner = {
  type: "success" | "error";
  title: string;
  body: string;
  retry: boolean;
};

/** The banner after an export: done (the file's own count and total), too large, or failed. */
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
      count: run.answer.jobs,
      total: formatMoney(cents as Cents, LOCALE),
    }),
    body: t("insights.exportedBody"),
    retry: false,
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
