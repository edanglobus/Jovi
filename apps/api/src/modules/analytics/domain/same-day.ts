// Which days of the month before a month is compared with (B458).
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import { monthChoices } from "@jovi/shared";

/** `count` months back from `month` (yyyy-mm). */
export const monthsBack = (month: string, count: number) =>
  monthChoices(month, count + 1)[count] ?? month;

export function lastDayOf(month: string): number {
  const [year = 0, number = 0] = month.split("-").map(Number);
  // Day 0 of the next month is the last day of this one.
  return new Date(Date.UTC(year, number, 0)).getUTCDate();
}

/** The same day of the month before, or its last day when it is shorter; all of it once finished. */
export function sameDayBefore(asked: { month: string; throughDay: number; isRunning: boolean }): {
  month: string;
  throughDay: number;
} {
  const month = monthsBack(asked.month, 1);
  const lastDay = lastDayOf(month);
  return { month, throughDay: asked.isRunning ? Math.min(asked.throughDay, lastDay) : lastDay };
}
