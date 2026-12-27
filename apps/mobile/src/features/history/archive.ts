// The months archive (F12, B71): History lists every month with its numbers and settlement pill;
// a month opens Month detail. The API decides the months, numbers and settlement state; this
// builds the routes, the words and the states.
// Spec: agent-os/specs/2026-12-15-0800-monthly-archive
import {
  type BusinessActions,
  DEFAULT_LOCALE,
  dateTimeFormat,
  formatDay,
  type HistoryMonth,
  type HistoryMonths,
  isGoneCode,
} from "@jovi/shared";
import { t } from "../../i18n";
import { historyBusiness, wholeDollars } from "./history";

type Settlement = HistoryMonth["settlement"];

/** History in Look back opens the months list. */
export const historyLinkRoute = () => ({ pathname: "/history" }) as const;

/** History's row in Look back (B381), for anyone in a business. */
export const historyLookBack = (businesses: BusinessActions) =>
  historyBusiness(businesses) === null
    ? null
    : ({
        id: "history",
        title: t("history.open"),
        line: t("history.openLine"),
        icon: "clock",
        href: historyLinkRoute(),
      } as const);

/** Month detail's Back goes to the months list. */
export const monthDetailBackRoute = () => ({ pathname: "/history" }) as const;

export const monthRoute = (month: string) =>
  ({ pathname: "/history/[month]", params: { month } }) as const;

const monthName = (month: string) =>
  dateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );

export interface ArchiveMonthRow {
  month: string;
  title: string;
  line: string;
  pill: Settlement;
  pillLabel: string;
}

/** "November" / "$18,420 · profit $9,870 · 142 jobs" (a tech: "earned $X", never profit). */
export function archiveMonthRow(m: HistoryMonth, scope: HistoryMonths["scope"]): ArchiveMonthRow {
  const revenue = wholeDollars(m.revenueCents);
  const line =
    scope === "business"
      ? t("archive.ownerLine", {
          revenue,
          profit:
            m.businessProfitCents === null
              ? t("archive.profitNotKnown")
              : wholeDollars(m.businessProfitCents),
          count: m.jobsDone,
        })
      : t("archive.techLine", {
          revenue,
          earned: wholeDollars(m.earningsCents ?? 0),
          count: m.jobsDone,
        });
  return {
    month: m.month,
    title: monthName(m.month),
    line,
    pill: m.settlement,
    pillLabel: t(m.settlement === "open" ? "archive.open" : "archive.closed"),
  };
}

export interface ArchiveSection {
  year: string;
  /** "$94,920 revenue · 747 jobs so far". */
  line: string;
  /** "2026 · $94,920 revenue · 747 jobs so far", for screen readers. */
  title: string;
  months: ArchiveMonthRow[];
}

/** One card per year of the answer, newest first, with its months newest first. */
export function archiveSections(data: HistoryMonths): ArchiveSection[] {
  return data.years.map((y) => {
    const year = String(y.year);
    const line = t("archive.year", { revenue: wholeDollars(y.revenueCents), count: y.jobsDone });
    return {
      year,
      line,
      title: `${year} · ${line}`,
      months: data.months
        .filter((m) => m.month.startsWith(`${year}-`))
        .map((m) => archiveMonthRow(m, data.scope)),
    };
  });
}

export type ArchiveState = "loading" | "offline" | "failed" | "gone" | "empty" | "ready";

/** Which state History shows. A failed reload keeps the list, unless access is gone. */
export function archiveState(query: {
  isPending: boolean;
  data: HistoryMonths | undefined;
  errorCode: string | null;
  offline: boolean;
}): ArchiveState {
  if (isGoneCode(query.errorCode)) return "gone";
  if (query.data) return query.data.months.some((m) => m.jobsDone > 0) ? "ready" : "empty";
  if (query.isPending) return "loading";
  return query.offline ? "offline" : "failed";
}

/** Month detail's subtitle once the month's settlement state is known. */
export const monthDetailSubtitle = (settlement: Settlement): string =>
  t(settlement === "open" ? "archive.settlementOpen" : "archive.settlementClosed");

/**
 * History's info card (B195, design 268:9419): when this week's settle-up closes, by the API's
 * date. Only an owner (business.manage, display only) is told where to change the day. None
 * while the months load or failed.
 */
export function settleUpCard(input: {
  data: HistoryMonths | undefined;
  state: ArchiveState;
  canChangeDay: boolean;
}): string | null {
  if (!input.data || input.state !== "ready") return null;
  const day = formatDay(input.data.settleUp.nextOn, DEFAULT_LOCALE);
  return t(input.canChangeDay ? "archive.settleUpOwner" : "archive.settleUp", { day });
}
