// This month's breakdowns on web (F9, B191, B192 payment highlight). The API decides every number and which highlights
// apply (B191 analytics.month_breakdowns); this words them, sizes bars, folds "Other" and picks
// the cards' state. Spec: agent-os/specs/2026-12-15-1125-month-breakdowns; the payment, lead
// source, weekday and hour cards: agent-os/specs/2026-12-18-2040-web-breakdown-cards (B247)
import {
  BREAKDOWN_TREND_MONTHS,
  DAY_HOURS,
  type Highlight,
  type MonthBreakdowns,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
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
        name: personName(highlight.name),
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
export type BarRow = {
  key: string;
  name: string;
  /** "58 jobs", on a tech's row only. */
  jobs?: string;
  amount: string;
  size: number;
};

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

/** By technician: one row per line; no tech is "Unassigned", a gone name "Removed person". */
export function techRows(lines: MonthBreakdowns["byTech"]): BarRow[] {
  const highest = Math.max(0, ...lines.map((line) => line.revenueCents));
  return lines.map((line) => ({
    // At most one line has no tech.
    key: line.techId ?? "none",
    name: line.techId === null ? t("insights.unassigned") : personName(line.name),
    jobs: t("insights.jobsCount", { count: line.jobsDone }),
    amount: money(line.revenueCents),
    size: size(line.revenueCents, highest),
  }));
}

/** Index of the highest value above 0, the first on a tie; -1 when none is above 0. */
const topIndex = (values: number[]) => {
  const highest = Math.max(0, ...values);
  return highest > 0 ? values.indexOf(highest) : -1;
};

/** Revenue per line for picking the subtitle's top; the null ("Not set") line never tops it. */
const subtitleRevenue = <T extends { revenueCents: number }>(
  lines: T[],
  isNull: (line: T) => boolean,
) => lines.map((line) => (isNull(line) ? 0 : line.revenueCents));

/** A list card: rows in the API's order and a subtitle naming the top line, if any. */
export type ListCard = { subtitle: string | null; rows: BarRow[] };

/** Share of the month's revenue: basis points half up, then whole percent half up (as B192). */
const share = (cents: number, total: number) =>
  total > 0 ? percent(Math.round((cents * 10000) / total)) : 0;

/** By payment method: "Cash · 61%" and the amount per line; no method is "Not set". */
export function paymentCard(lines: MonthBreakdowns["byPaymentMethod"]): ListCard {
  const total = lines.reduce((sum, line) => sum + line.revenueCents, 0);
  const highest = Math.max(0, ...lines.map((line) => line.revenueCents));
  const worded = lines.map((line) => ({
    key: line.method ?? "none",
    method: line.method ? t(`jobs.payment.${line.method}`) : t("insights.notSet"),
    percent: share(line.revenueCents, total),
    amount: money(line.revenueCents),
    size: size(line.revenueCents, highest),
  }));
  const top = worded[topIndex(subtitleRevenue(lines, (line) => line.method === null))];
  return {
    subtitle: top
      ? t("insights.topPaymentMethod", { method: top.method, percent: top.percent })
      : null,
    rows: worded.map(({ method, percent, ...row }) => ({
      ...row,
      name: t("insights.paymentRow", { method, percent }),
    })),
  };
}

/** By lead source: name and amount per line; no source is "Not set". */
export function leadSourceCard(lines: MonthBreakdowns["byLeadSource"]): ListCard {
  const highest = Math.max(0, ...lines.map((line) => line.revenueCents));
  const rows = lines.map((line) => ({
    key: line.leadSource ?? "none",
    name: line.leadSource ? t(`jobs.detail.source.${line.leadSource}`) : t("insights.notSet"),
    amount: money(line.revenueCents),
    size: size(line.revenueCents, highest),
  }));
  const top = rows[topIndex(subtitleRevenue(lines, (line) => line.leadSource === null))];
  return {
    subtitle: top ? t("insights.topLeadSource", { source: top.name }) : null,
    rows,
  };
}

/** One column of the weekday or hour card; `top` is drawn in ink. */
export type Column = { key: string; label: string; size: number; top: boolean; title: string };
export type ColumnCard = { subtitle: string | null; columns: Column[] };

type Slot = { jobsDone: number; revenueCents: number };

const columnTitle = (label: string, slot: Slot) =>
  t("insights.columnTitle", {
    label,
    amount: money(slot.revenueCents),
    jobs: t("insights.jobsCount", { count: slot.jobsDone }),
  });

// Design order Mon to Sun; the API's weekday 0 is Sunday.
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

/** By weekday: Mon to Sun, bars by revenue, the top day in ink. */
export function weekdayCard(lines: MonthBreakdowns["byWeekday"]): ColumnCard {
  const days = WEEK_ORDER.map((weekday) => ({
    weekday,
    slot: lines.find((line) => line.weekday === weekday) ?? { jobsDone: 0, revenueCents: 0 },
  }));
  const revenue = days.map((day) => day.slot.revenueCents);
  const highest = Math.max(0, ...revenue);
  const top = topIndex(revenue);
  const topDay = days[top];
  return {
    subtitle: topDay
      ? t("insights.topWeekday", { day: t(`insights.day.${topDay.weekday}`) })
      : null,
    columns: days.map((day, index) => {
      const label = t(`insights.dayShort.${day.weekday}`);
      return {
        key: String(day.weekday),
        label,
        size: size(day.slot.revenueCents, highest),
        top: index === top,
        title: columnTitle(label, day.slot),
      };
    }),
  };
}

/** The design shows 8a to 7p; the card widens to the first and last hour with a job. */
const FIRST_HOUR = 8;
const LAST_HOUR = 19;
const NOON = 12;

/** 12-hour clock number: 0 → 12, 13 → 1. */
const clockHour = (hour: number) => hour % NOON || NOON;
const isPm = (hour: number) => hour % DAY_HOURS >= NOON;

const hourLabel = (hour: number) =>
  t(isPm(hour) ? "insights.hourPm" : "insights.hourAm", { hour: clockHour(hour) });

/**
 * "9 to 11 AM", "11 AM to 1 PM": the busiest two hours side by side, the earliest on a tie.
 * Windows start at 0 to 22: 11 PM is not paired with midnight, another day's hour.
 */
function busyHours(jobs: number[]): string | null {
  const pairs = jobs.slice(0, -1).map((count, hour) => count + (jobs[hour + 1] ?? 0));
  const start = topIndex(pairs);
  if (start < 0) return null;
  const end = start + 2;
  const half = (hour: number) => t(isPm(hour) ? "insights.pm" : "insights.am");
  return isPm(start) === isPm(end)
    ? t("insights.busyHours", { from: clockHour(start), to: clockHour(end), half: half(start) })
    : t("insights.busyHoursAcross", {
        from: clockHour(start),
        fromHalf: half(start),
        to: clockHour(end),
        toHalf: half(end),
      });
}

/** By hour: 8a to 7p widened to every hour with a job, bars by jobs, the busiest in ink. */
export function hourCard(lines: MonthBreakdowns["byHour"]): ColumnCard {
  const slots = Array.from(
    { length: DAY_HOURS },
    (_, hour) => lines.find((line) => line.hour === hour) ?? { jobsDone: 0, revenueCents: 0 },
  );
  const jobs = slots.map((slot) => slot.jobsDone);
  const busy = jobs.flatMap((count, hour) => (count > 0 ? [hour] : []));
  const first = Math.min(FIRST_HOUR, ...busy);
  const last = Math.max(LAST_HOUR, ...busy);
  const highest = Math.max(0, ...jobs);
  const top = topIndex(jobs);
  return {
    subtitle: busyHours(jobs),
    columns: slots.slice(first, last + 1).map((slot, index) => {
      const hour = first + index;
      const label = hourLabel(hour);
      return {
        key: String(hour),
        label,
        size: size(slot.jobsDone, highest),
        top: hour === top,
        title: columnTitle(label, slot),
      };
    }),
  };
}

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
