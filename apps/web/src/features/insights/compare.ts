// Compare periods on web (F12, F9, B190): two months side by side with a Difference card. The API
// decides every number (B26, one call per month); this reads the months from the URL search,
// builds the cards and picks the page state.
// Spec: agent-os/specs/2026-12-15-1050-compare-months
import type { MonthNumbers } from "@jovi/shared";
import { t } from "../../i18n";
import type { QueryView } from "../ui";
import {
  type Difference,
  difference,
  type InsightsState,
  insightsState,
  isMonth,
  jobCount,
  monthName,
  numberRows,
  type StatChange,
  showNumber,
} from "./insights";

export type CompareMonths = { month: string; with: string };
export type CompareSide = { month: string; numbers: MonthNumbers };
export type CompareRow = { key: keyof MonthNumbers; label: string; value: string };
export type DifferenceRow = CompareRow & { news: StatChange["news"] };
export type CompareCard<Row = CompareRow> = { title: string; subtitle: string | null; rows: Row[] };
export type CompareCards = {
  a: CompareCard;
  b: CompareCard;
  difference: CompareCard<DifferenceRow>;
};

/** The same month a year before (yyyy-mm). */
export const sameMonthLastYear = (month: string) =>
  `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`;

/**
 * The two months from the URL search. A wrong or missing `month` is the business's current month;
 * a wrong or missing `with` is A's same month last year (the design's default).
 */
export function compareMonths(search: Record<string, unknown>, current: string): CompareMonths {
  const month = isMonth(search.month) ? search.month : current;
  return { month, with: isMonth(search.with) ? search.with : sameMonthLastYear(month) };
}

/** The route's search: only the strings; `compareMonths` checks they are months. */
export const compareSearch = (
  search: Record<string, unknown>,
): { month?: string; with?: string } => ({
  ...(typeof search.month === "string" && { month: search.month }),
  ...(typeof search.with === "string" && { with: search.with }),
});

/** The compare page for two months, e.g. "/insights/compare?month=2026-11&with=2026-10". */
export const compareHref = (month: string, other: string) =>
  `/insights/compare?month=${month}&with=${other}`;

/** "Servlex · Nov 2026 vs Nov 2025 · 246 jobs.xlsx" (B239): This month's file name with both months. */
export const compareFileName = (months: CompareMonths, jobs: number) =>
  t("insights.fileName", {
    month: t("insights.versus", {
      a: monthName(months.month, "shortYear"),
      b: monthName(months.with, "shortYear"),
    }),
    ...jobCount(jobs),
  });

/** The compare export's ask (B239); null when both months are the same (nothing to compare). */
export const compareExportAsk = (businessId: string, months: CompareMonths) =>
  months.month === months.with
    ? null
    : {
        body: { businessId, month: months.month, with: months.with },
        fileName: (jobs: number) => compareFileName(months, jobs),
      };

/** The archive's year view of month A's year (Full year chip, issue 262). */
export const fullYearHref = (month: string) => `/insights/history?year=${month.slice(0, 4)}`;

/** "+42%", "−1.7 pt", "Same", or "—" when there is nothing to compare. */
const differenceWords = (change: Difference | null) => {
  if (change === null) return t("insights.noValue");
  if (change.way === "same") return t("insights.noChange");
  return t(change.way === "up" ? "insights.plus" : "insights.minus", { amount: change.amount });
};

/** Cards A, B and Difference, each with the five numbers in design order. */
export function compareCards(a: CompareSide, b: CompareSide): CompareCards {
  const yearApart = b.month === sameMonthLastYear(a.month);
  const sameName = a.month.slice(5) === b.month.slice(5);
  const card = (side: CompareSide, subtitle: string | null): CompareCard => ({
    title: monthName(side.month),
    subtitle,
    rows: numberRows().map(({ key, label, kind }) => ({
      key,
      label,
      value: showNumber(kind, side.numbers[key]),
    })),
  });
  return {
    a: card(a, yearApart ? t("insights.thisYear") : null),
    b: card(b, yearApart ? t("insights.lastYear") : null),
    difference: {
      title: t("insights.difference"),
      subtitle: t("insights.versus", {
        a: monthName(a.month),
        b: sameName ? b.month.slice(0, 4) : monthName(b.month),
      }),
      rows: numberRows().map(({ key, label, kind }) => {
        const change = difference(kind, a.numbers[key], b.numbers[key]);
        return { key, label, value: differenceWords(change), news: change?.news ?? "none" };
      }),
    },
  };
}

/**
 * The page state from every month call (the current month and both months shown): one failure
 * is the page's failure (access gone first), numbers are held only when every call has them.
 * No empty state: a month with no jobs shows its zeros.
 */
export function compareState(
  businessId: string | null,
  calls: Omit<QueryView, "isEmpty" | "online">[],
  online: boolean,
): InsightsState {
  const codes = calls.flatMap((call) => (call.errorCode === null ? [] : [call.errorCode]));
  const gone = codes.find((code) => code === "permission_denied" || code === "not_found");
  return insightsState(businessId, {
    isPending: calls.some((call) => call.isPending),
    hasData: calls.every((call) => call.hasData),
    isEmpty: false,
    errorCode: gone ?? codes[0] ?? null,
    online,
  });
}
