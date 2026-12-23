// This month in numbers (F9, B26). The API decides the numbers and the scope; this only turns
// them into tiles, offers months and picks the state. Spec: agent-os/specs/2026-12-14-2035-monthly-insights
import type { BusinessActions, MonthInsights, MonthNumbers } from "@jovi/shared";
import { monthChoices, seesOwnOnly } from "@jovi/shared";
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

/**
 * The business shown until a business picker exists (B41): the first by id. Not an employer: a
 * tech's month there is My month (B462).
 */
export const insightsBusiness = (businesses: BusinessActions): string | null =>
  Object.keys(businesses)
    .filter((id) => !seesOwnOnly(businesses[id] ?? []))
    .sort()[0] ?? null;

/** Where Look back's This month opens (B139): shown to anyone the screen has a business for. */
export const insightsLink = (businesses: BusinessActions): { href: "/insights" } | null =>
  insightsBusiness(businesses) === null ? null : { href: "/insights" };

/** This month's row in Look back (B381). Its line says what the screen's own business lets them see. */
export function insightsLookBack(businesses: BusinessActions) {
  const link = insightsLink(businesses);
  if (!link) return null;
  const seesBusiness =
    businesses[insightsBusiness(businesses) ?? ""]?.includes("analytics.view_all");
  return {
    id: "insights",
    title: t("insights.open"),
    line: t(seesBusiness ? "insights.openBusinessLine" : "insights.openOwnLine"),
    icon: "chart",
    ...link,
  } as const;
}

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
