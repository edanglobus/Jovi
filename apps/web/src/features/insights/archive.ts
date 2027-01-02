// Monthly archive (History) on web (F12, B189). The API decides every number (B71's
// listHistoryMonths); this reads the year from the URL search, builds the chips and the rows.
// Spec: agent-os/specs/2026-12-15-1520-monthly-archive-web; export: 2026-12-15-1700-archive-export
import { type HistoryMonth, type JobFilters, monthBounds } from "@jovi/shared";
import { t } from "../../i18n";
import { difference, jobCount, monthName, showNumber } from "./insights";
import { insightsHref } from "./url";

/** A year, or every month answered. */
export type ArchiveYear = number | "all";

export type YearChip = { label: string; year: ArchiveYear; pressed: boolean };

export type ArchiveRow = {
  id: string;
  month: string;
  name: string;
  revenue: string;
  profit: string;
  jobs: string;
  /** "29 jobs" */
  jobsLine: string;
  average: string;
  settlement: HistoryMonth["settlement"];
  /** Has jobs that came from an owner's file (B856). */
  isImported: boolean;
  vsPrev: string;
  href: string;
};

/** null: imported jobs whose file doesn't say it. A part of it would look like the whole month (B856). */
const profitText = (cents: number | null) =>
  cents === null ? t("insights.notKnown") : showNumber("money", cents);

const YEAR = /^\d{4}$/;

/** The year in the URL search as a number, or null when it is not one. */
const yearOf = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && YEAR.test(value)) return Number(value);
  return null;
};

/**
 * The pressed year: the search's `year` when answered, "all", else the newest
 * year, or every month in the new look (B1019).
 */
export function archiveYear(
  search: Record<string, unknown>,
  years: number[],
  isNewLook = false,
): ArchiveYear {
  if (search.year === "all") return "all";
  const year = yearOf(search.year);
  if (year !== null && years.includes(year)) return year;
  return isNewLook ? "all" : (years[0] ?? "all");
}

/** One chip per year (newest first), then All time. */
export const yearChips = (years: number[], pressed: ArchiveYear): YearChip[] =>
  [...years, "all" as const].map((year) => ({
    label: year === "all" ? t("insights.allTime") : String(year),
    year,
    pressed: year === pressed,
  }));

/** "↑ 12%", "↓ 1%", "Same", or "—" with nothing to compare (B106's difference rule). */
function vsPrev(now: HistoryMonth, before: HistoryMonth | undefined) {
  const change = difference("percent", now.revenueCents, before?.revenueCents ?? null);
  if (change === null) return t("insights.noValue");
  if (change.way === "same") return t("insights.noChange");
  return t(change.way === "up" ? "insights.up" : "insights.down", { amount: change.amount });
}

/** No month with a job yet (B215, same rule as the phone's History): show the Empty state. */
export const archiveEmpty = (months: HistoryMonth[]): boolean =>
  months.every((one) => one.jobsDone === 0);

/**
 * The rows of the pressed year, newest first as answered. vs prev. compares with the month after
 * it in the answer, also when that month is in another year.
 */
export const archiveRows = (months: HistoryMonth[], year: ArchiveYear): ArchiveRow[] =>
  months
    .map((one, at) => ({
      id: one.month,
      month: one.month,
      name: monthName(one.month),
      revenue: showNumber("money", one.revenueCents),
      profit: profitText(one.businessProfitCents),
      jobs: showNumber("count", one.jobsDone),
      jobsLine: t("insights.jobsCount", { count: one.jobsDone }),
      average: showNumber("money", one.averageCents),
      settlement: one.settlement,
      isImported: (one.importedJobs ?? 0) > 0,
      vsPrev: vsPrev(one, months[at + 1]),
      href: insightsHref(one.month),
    }))
    .filter((row) => year === "all" || row.month.startsWith(`${year}-`));

/** Said once under the table when it is so for every month, else on the rows it is about. */
export function importedMonths(rows: ArchiveRow[]): { rows: ArchiveRow[]; note: string | null } {
  if (!rows.some((row) => row.isImported)) return { rows, note: null };
  const note = t("insights.importedNote");
  if (rows.length === 1 || !rows.every((row) => row.isImported)) return { rows, note };
  return {
    rows: rows.map((row) => ({ ...row, isImported: false })),
    note: `${t("insights.importedAll")} ${note}`,
  };
}

/**
 * The export ask (B211): the year's done and canceled jobs, its bounds in the business time zone;
 * All time has no bounds. Statuses as This month's (B106).
 */
export const archiveExportBody = (
  businessId: string,
  year: ArchiveYear,
  timeZone: string,
): JobFilters => ({
  businessId,
  ...(year === "all"
    ? {}
    : {
        from: monthBounds(`${year}-01`, timeZone).from,
        to: monthBounds(`${year}-12`, timeZone).to,
      }),
  statuses: ["done", "canceled"],
});

/** "Servlex · 2026 · 1,204 jobs.xlsx", "Servlex · All time · 1 job.xlsx". */
export const archiveFileName = (year: ArchiveYear, jobs: number) =>
  t("insights.fileName", {
    month: year === "all" ? t("insights.allTime") : String(year),
    ...jobCount(jobs),
  });
