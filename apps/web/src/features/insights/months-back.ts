// Money's Look back in the new look (B959, picture 49): every month with its jobs, charged and kept, by year.
// The API decides every number.
import type { HistoryMonth } from "@jovi/shared";
import { t } from "../../i18n";
import { archiveRows } from "./archive";

export type MonthBack = {
  id: string;
  name: string;
  /** "so far", of the month that isn't over. */
  note: string | null;
  jobs: string;
  /** "29 jobs" */
  jobsLine: string;
  revenue: string;
  profit: string;
  /** Of the month with the most jobs, 0 to 1. */
  size: number;
  href: string;
};

/** Newest first. `thisMonth`: yyyy-mm in the business's zone. */
export function monthsBack(
  months: HistoryMonth[],
  thisMonth: string,
): { year: string; months: MonthBack[] }[] {
  const most = Math.max(1, ...months.map(({ jobsDone }) => jobsDone));
  const jobsOf = new Map(months.map(({ month, jobsDone }) => [month, jobsDone]));
  const rows = archiveRows(months, "all").map(
    ({ id, name, jobs, jobsLine, revenue, profit, href }) => ({
      id,
      // The year is over its months.
      name: name.replace(/ \d{4}$/, ""),
      note: id === thisMonth ? t("insights.monthSoFar") : null,
      ...{ jobs, jobsLine, revenue, profit, href },
      size: (jobsOf.get(id) ?? 0) / most,
    }),
  );
  const years = [...new Set(rows.map(({ id }) => id.slice(0, 4)))];
  return years.map((year) => ({ year, months: rows.filter(({ id }) => id.startsWith(year)) }));
}
