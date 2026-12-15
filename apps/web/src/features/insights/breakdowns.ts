// This month's breakdowns on web (F9, B191, B192 payment highlight). The API decides every number and which highlights
// apply (B191 analytics.month_breakdowns); this words them, sizes bars, folds "Other" and picks
// the cards' state. Spec: agent-os/specs/2026-12-15-1125-month-breakdowns
import { BREAKDOWN_TREND_MONTHS, type Highlight, type MonthBreakdowns } from "@jovi/shared";
import { t } from "../../i18n";
import { monthName, showNumber } from "./insights";

/** Profit by job type shows at most this many rows; past it, the last one is "Other". */
export const MAX_JOB_TYPE_ROWS = 5;

const money = (cents: number) =>
  cents < 0
    ? t("insights.minus", { amount: showNumber("money", -cents) })
    : showNumber("money", cents);

/** Whole percent, half up, from basis points (3850 → 39). */
const percent = (basisPoints: number) => Math.round(basisPoints / 100);

/** A bar's length, 0..1 against the highest; below 0 or no highest is an empty bar. */
const size = (cents: number, highest: number) => (highest > 0 ? Math.max(cents, 0) / highest : 0);

const jobsLine = (cents: number, count: number) =>
  t("insights.fromJobs", { amount: money(cents), count });

export type HighlightCard = { kind: Highlight["kind"]; title: string; subtitle: string };

function highlightCard(highlight: Highlight): HighlightCard {
  const { kind } = highlight;
  if (kind === "top_job_type") {
    return {
      kind,
      title: t("insights.topJobType", {
        name: highlight.name,
        percent: percent(highlight.shareBasisPoints),
      }),
      subtitle: jobsLine(highlight.profitCents, highlight.jobsDone),
    };
  }
  if (kind === "top_payment_method") {
    return {
      kind,
      title: t("insights.topPaymentMethod", {
        method: t(`jobs.payment.${highlight.method}`),
        percent: percent(highlight.shareBasisPoints),
      }),
      // Design: "collected by techs"; when techs held none, the B191 jobs line.
      subtitle:
        highlight.collectedByTechsCents > 0
          ? t("insights.collectedByTechs", { amount: money(highlight.collectedByTechsCents) })
          : jobsLine(highlight.revenueCents, highlight.jobsDone),
    };
  }
  if (kind === "top_tech") {
    return {
      kind,
      title: t("insights.topTech", {
        name: highlight.name ?? t("insights.formerTech"),
        percent: percent(highlight.shareBasisPoints),
      }),
      subtitle: jobsLine(highlight.revenueCents, highlight.jobsDone),
    };
  }
  return {
    kind,
    title: t("insights.bestMonthIn", {
      month: monthName(highlight.month, "monthOnly"),
      count: BREAKDOWN_TREND_MONTHS,
    }),
    subtitle: t("insights.monthRevenue", { amount: money(highlight.revenueCents) }),
  };
}

/** One card per highlight the API chose, in its order. */
export const highlightCards = (breakdowns: MonthBreakdowns) =>
  breakdowns.highlights.map(highlightCard);

export type TrendBar = {
  month: string;
  label: string;
  amount: string;
  size: number;
  current: boolean;
};

/** 6-month revenue: the subtitle from bestMonth, one bar per month, the asked month marked. */
export function trendCard(breakdowns: MonthBreakdowns): {
  subtitle: string | null;
  bars: TrendBar[];
} {
  const highest = Math.max(0, ...breakdowns.revenueByMonth.map((one) => one.revenueCents));
  return {
    subtitle: breakdowns.bestMonth
      ? t("insights.bestMonth", { month: monthName(breakdowns.bestMonth, "monthOnly") })
      : null,
    bars: breakdowns.revenueByMonth.map((one) => ({
      month: one.month,
      label: monthName(one.month, "short"),
      amount: money(one.revenueCents),
      size: size(one.revenueCents, highest),
      current: one.month === breakdowns.month,
    })),
  };
}

/** `key`: the job type id, or "other" for the folded row (names can repeat). */
export type BarRow = { key: string; name: string; amount: string; size: number };

/** Profit by job type: at most 5 rows; more types fold into "Other" (cents of one business). */
export function jobTypeRows(lines: NonNullable<MonthBreakdowns["profitByJobType"]>): BarRow[] {
  const folded =
    lines.length > MAX_JOB_TYPE_ROWS
      ? [
          ...lines.slice(0, MAX_JOB_TYPE_ROWS - 1),
          {
            jobTypeId: "other",
            name: t("insights.otherTypes"),
            profitCents: lines
              .slice(MAX_JOB_TYPE_ROWS - 1)
              .reduce((sum, line) => sum + line.profitCents, 0),
          },
        ]
      : lines;
  const highest = Math.max(0, ...folded.map((row) => row.profitCents));
  return folded.map((row) => ({
    key: row.jobTypeId,
    name: row.name,
    amount: money(row.profitCents),
    size: size(row.profitCents, highest),
  }));
}

export type TechRow = { initial: string; name: string; jobs: string; amount: string };

/** By technician: one row per line; no tech is "Unassigned", a gone name "Former tech". */
export const techRows = (lines: MonthBreakdowns["byTech"]): TechRow[] =>
  lines.map((line) => {
    const name =
      line.techId === null ? t("insights.unassigned") : (line.name ?? t("insights.formerTech"));
    return {
      initial: name.charAt(0).toUpperCase(),
      name,
      jobs: t("insights.jobsCount", { count: line.jobsDone }),
      amount: money(line.revenueCents),
    };
  });

export type BreakdownsView = "none" | "loading" | "error" | "ready";

// Access gone: the held breakdowns must not show.
const GONE = new Set(["permission_denied", "not_found"]);

/** The cards' state under the tiles: only on a month with numbers shown. */
export function breakdownsView(
  page: string,
  query: { isPending: boolean; hasData: boolean; errorCode: string | null },
): BreakdownsView {
  if (page !== "ready" && page !== "stale" && page !== "offline") return "none";
  if (query.errorCode !== null && GONE.has(query.errorCode)) return "error";
  if (query.hasData) return "ready";
  if (query.errorCode !== null) return "error";
  return "loading";
}
