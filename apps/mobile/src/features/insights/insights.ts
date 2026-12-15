// This month in numbers (F9, B26). The API decides the numbers and the scope; this only turns
// them into tiles, offers months and picks the state. Spec: agent-os/specs/2026-12-14-2035-monthly-insights
import type { BusinessActions, MonthInsights, MonthNumbers, MyMonth } from "@jovi/shared";
import { t } from "../../i18n";

export type ChangeDirection = "up" | "down" | "same";
export interface TileChange {
  direction: ChangeDirection;
  text: string;
}
export interface InsightTile {
  key: string;
  label: string;
  value: string;
  /** Against last month; null when either month has no value. */
  change: TileChange | null;
  /** A drop is good news (cancel rate). */
  lowerIsBetter: boolean;
}

// One locale for money, months and weekdays until the app picks one per user.
const LOCALE = "en-US";

// The design shows whole dollars on tiles.
const dollars = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const wholeDollars = (cents: number) => dollars.format(cents / 100);
const percent = (basisPoints: number) => `${(basisPoints / 100).toFixed(1)}%`;

type Kind = "money" | "count" | "rate";
const show = (kind: Kind, value: number) =>
  kind === "money" ? wholeDollars(value) : kind === "rate" ? percent(value) : String(value);
const showChange = (kind: Kind, diff: number) =>
  kind === "rate" ? t("insights.points", { points: (diff / 100).toFixed(1) }) : show(kind, diff);

function changeOf(kind: Kind, now: number | null, before: number | null): TileChange | null {
  if (now === null || before === null) return null;
  const diff = now - before;
  return {
    direction: diff > 0 ? "up" : diff < 0 ? "down" : "same",
    text: showChange(kind, Math.abs(diff)),
  };
}

export function insightTiles(month: MonthInsights): InsightTile[] {
  const own = month.scope === "own";
  const rows: { key: keyof MonthNumbers; label: string; kind: Kind }[] = [
    { key: "revenueCents", label: t("insights.revenue"), kind: "money" },
    own
      ? { key: "earningsCents", label: t("insights.myEarnings"), kind: "money" }
      : { key: "businessProfitCents", label: t("insights.businessProfit"), kind: "money" },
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
      change: changeOf(kind, now, month.previous[key]),
      lowerIsBetter: kind === "rate",
    };
  });
}

/** The month picker: the given month (yyyy-mm) and the 11 before it, newest first. */
export function monthChoices(current: string): string[] {
  const [year, month] = current.split("-").map(Number) as [number, number];
  return Array.from({ length: 12 }, (_, back) => {
    const index = year * 12 + (month - 1) - back;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
  });
}

/** "November 2026" for "2026-11"; months are labels, so no time zone shift. */
export const monthName = (month: string, withYear = true) =>
  new Intl.DateTimeFormat(LOCALE, {
    month: "long",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));

/** The month before a yyyy-mm month. */
export const monthBefore = (month: string): string => monthChoices(month)[1] as string;

/** The call's query: with no month chosen the API picks the business's current month. */
export const insightsQuery = (businessId: string, month: string | null) =>
  month === null ? { businessId } : { businessId, month };

/** The business shown until a business picker exists (B41): the first by id. */
export const insightsBusiness = (businesses: BusinessActions): string | null =>
  Object.keys(businesses).sort()[0] ?? null;

/** The Money tab's This month link (B139): shown to anyone the screen has a business for. */
export const insightsLink = (businesses: BusinessActions): { href: "/insights" } | null =>
  insightsBusiness(businesses) === null ? null : { href: "/insights" };

export type InsightsState = "loading" | "offline" | "failed" | "gone" | "empty" | "ready";

/**
 * Which state This month shows. A failed reload keeps the last numbers, unless access is gone.
 * Lost access is only not_found: the API answers a refused member 404, never permission_denied.
 * offline comes from the auth feature's isOffline.
 */
export function insightsState(query: {
  isPending: boolean;
  data: MonthInsights | undefined;
  errorCode: string | null;
  offline: boolean;
}): InsightsState {
  if (query.errorCode === "not_found") return "gone";
  if (query.data) {
    const { jobsDone, jobsCanceled } = query.data.current;
    return jobsDone + jobsCanceled === 0 ? "empty" : "ready";
  }
  if (query.isPending) return "loading";
  return query.offline ? "offline" : "failed";
}

// B144: a tech's "My month" (design earnings-my-month-default).
// Spec: agent-os/specs/2026-12-15-0019-tech-my-month

export interface EarningsChange {
  /** "↑ 8% vs October" or "Same as October". */
  text: string;
  direction: ChangeDirection;
  /** Only a drop is coloured (danger); the rest of the line stays muted. */
  danger: boolean;
}

export interface MyMonthLine {
  /** "You earned" amount, whole dollars. */
  earned: string;
  /** "↑ 8% vs October · 41 jobs · $96 average"; the % part only when last month earned. */
  text: string;
  /** The % part on its own, so only it gets a colour; null when it is left out. */
  change: EarningsChange | null;
  /** The line after the % part: "41 jobs · $96 average". */
  rest: string;
}

/** "↑ 8% vs October": whole percent, half up, from the two integers; null when last month earned 0. */
function earningsChange(month: MonthInsights): EarningsChange | null {
  const now = month.current.earningsCents ?? 0;
  const before = month.previous.earningsCents;
  if (before === null || before <= 0) return null;
  const change = changeOf("money", now, before);
  if (change === null) return null;
  const { direction } = change;
  const danger = direction === "down";
  const vs = monthName(monthBefore(month.month), false);
  if (direction === "same") return { text: t("insights.sameAs", { month: vs }), direction, danger };
  const points = Math.round((Math.abs(now - before) * 100) / before);
  const arrow = direction === "up" ? "↑" : "↓";
  return {
    text: t("insights.percentVs", { arrow, percent: String(points), month: vs }),
    direction,
    danger,
  };
}

/** The hero of My month: earnings, then % vs last month, jobs and average earnings per job. */
export function myMonthLine(month: MonthInsights): MyMonthLine {
  const change = earningsChange(month);
  const jobs = month.current.jobsDone;
  const average = month.myMonth?.averageEarningsCents ?? null;
  const rest = [
    jobs === 1 ? t("insights.oneJob") : t("insights.jobCount", { count: String(jobs) }),
    average === null ? undefined : t("insights.average", { amount: wholeDollars(average) }),
  ]
    .filter((part): part is string => part !== undefined)
    .join(" · ");
  return {
    earned: wholeDollars(month.current.earningsCents ?? 0),
    text: change ? `${change.text} · ${rest}` : rest,
    change,
    rest,
  };
}

export interface DayBar {
  /** "M" … "S". */
  label: string;
  /** "Saturday", for screen readers. */
  day: string;
  value: string;
  /** Bar length against the highest day, 0 to 1. */
  ratio: number;
  highlighted: boolean;
}

// 2024-01-01 is a Monday; weekday names come from Intl in the app's LOCALE.
const weekday = (index: number, style: "narrow" | "long") =>
  new Intl.DateTimeFormat(LOCALE, { weekday: style, timeZone: "UTC" }).format(
    new Date(Date.UTC(2024, 0, 1 + index)),
  );

/** Best days: 7 bars Monday first; the highest (earliest on a tie) is highlighted, none if all 0. */
export function myMonthBestDays(days: readonly number[]): {
  bars: DayBar[];
  subtitle: string | null;
} {
  const top = Math.max(0, ...days);
  const best = top > 0 ? days.indexOf(top) : -1;
  return {
    bars: days.map((cents, index) => ({
      label: weekday(index, "narrow"),
      day: weekday(index, "long"),
      value: wholeDollars(cents),
      ratio: top > 0 ? cents / top : 0,
      highlighted: index === best,
    })),
    subtitle: best >= 0 ? t("insights.paidMost", { day: weekday(best, "long") }) : null,
  };
}

export interface JobTypeRow {
  key: string;
  name: string;
  value: string;
  /** Bar length against the top type, 0 to 1. */
  ratio: number;
}

/** Earnings by job type, in the API's order (most first), bars relative to the top type. */
export function myMonthJobTypes(rows: MyMonth["byJobType"]): JobTypeRow[] {
  const top = Math.max(0, ...rows.map((row) => row.earningsCents));
  return rows.map((row) => ({
    key: row.jobTypeId,
    name: row.name,
    value: wholeDollars(row.earningsCents),
    ratio: top > 0 ? row.earningsCents / top : 0,
  }));
}

// Goal ring (B159, design earnings-my-month-default). Spec: agent-os/specs/2026-12-15-0110-monthly-goal
export interface GoalProgress {
  /** Earnings / goal in whole percent, half up, at least 0; can pass 100. */
  percent: number;
  /** How full the ring is, 0 to 1: never runs backwards, never wraps. */
  ringFraction: number;
  /** Average jobs still needed, rounded up; null when reached or with no positive average. */
  moreJobs: number | null;
}

export function goalProgress(
  earningsCents: number,
  goalCents: number,
  averageEarningsCents: number | null,
): GoalProgress {
  const earned = Math.max(0, earningsCents);
  // Integers only: floor(earned * 100 / goal + 0.5) without a float.
  const percent = Math.floor((200 * earned + goalCents) / (2 * goalCents));
  const left = goalCents - earned;
  return {
    percent,
    ringFraction: Math.min(1, earned / goalCents),
    moreJobs:
      left > 0 && averageEarningsCents !== null && averageEarningsCents > 0
        ? Math.ceil(left / averageEarningsCents)
        : null,
  };
}

export interface GoalCard {
  percent: string;
  label: string;
  goal: string;
  ringFraction: number;
  moreJobs: string | null;
  /** What a screen reader says for the whole card. */
  accessibilityLabel: string;
}

/** The goal ring card of My month; null with no goal or in scope business. */
export function goalCard(month: MonthInsights): GoalCard | null {
  const goalCents = month.myMonth?.goalCents ?? null;
  if (month.myMonth === null || goalCents === null) return null;
  const progress = goalProgress(
    month.current.earningsCents ?? 0,
    goalCents,
    month.myMonth.averageEarningsCents,
  );
  const jobs = progress.moreJobs;
  const percent = `${progress.percent}%`;
  const goal = wholeDollars(goalCents);
  const moreJobs =
    jobs === null
      ? null
      : jobs === 1
        ? t("insights.oneMoreJob")
        : t("insights.moreJobs", { count: String(jobs) });
  const ring = t("insights.goalRingLabel", { percent, goal });
  return {
    percent,
    label: t("insights.monthlyGoal"),
    goal,
    ringFraction: progress.ringFraction,
    moreJobs,
    accessibilityLabel: moreJobs ? t("insights.goalRingWithJobs", { ring, moreJobs }) : ring,
  };
}
