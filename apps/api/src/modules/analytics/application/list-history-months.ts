// The months archive (F12, B71). The database decides the months, numbers, scope and settlement
// state; this adds the year lines so the phone adds nothing.
// Spec: agent-os/specs/2026-12-15-0800-monthly-archive
import type { HistoryMonth, HistoryMonths } from "@jovi/shared";
import type { HistoryMonthsRepo } from "./ports";

/** One line per year, in the months' order (newest first): sums of its months. */
export function yearsOf(months: HistoryMonth[]): HistoryMonths["years"] {
  const years: HistoryMonths["years"] = [];
  for (const m of months) {
    const year = Number(m.month.slice(0, 4));
    let line = years.at(-1);
    if (line?.year !== year) {
      line = { year, revenueCents: 0, jobsDone: 0 };
      years.push(line);
    }
    line.revenueCents += m.revenueCents;
    line.jobsDone += m.jobsDone;
  }
  return years;
}

export const listHistoryMonths =
  ({ months }: { months: HistoryMonthsRepo }) =>
  async (userId: string, businessId: string): Promise<HistoryMonths> => {
    const read = await months.read(userId, businessId);
    return { ...read, years: yearsOf(read.months) };
  };
