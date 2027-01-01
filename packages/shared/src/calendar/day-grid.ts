// The hours of one day drawn as a grid, a column for each tech, on the web and on the phone.
// Specs: agent-os/specs/2026-12-23-1500-web-calendar-v4 and 2026-12-28-1400-servlex-look
import type { Calendar } from "../contract/jobs";
import { businessClock, nowLine, placeBlock } from "./calendar";

/** A day is drawn from midnight to midnight, as in any calendar (B954). What shows it scrolls. */
export const GRID_HOURS = { from: 0, to: 24 } as const;

/** Where a day with no jobs opens. */
const QUIET_HOUR = 8;
/** What was there just before now stays in view. */
const HOURS_BEFORE_NOW = 2;

/** One day of the days that were read: the week line and the day come from one read. */
export function calendarDay(week: Calendar, day: string): Calendar {
  const { timeZone } = week;
  const jobs = week.jobs.filter((job) => businessClock(new Date(job.start), timeZone).day === day);
  return { ...week, from: day, days: 1, jobs };
}

/** The hour at the top when a day opens: a little before now, on another day its first job. */
export function dayOpensAt(
  { from: day, jobs, timeZone }: Pick<Calendar, "from" | "jobs" | "timeZone">,
  now: Date,
): number {
  const minute = nowLine(now, day, timeZone);
  if (minute !== null) return Math.max(GRID_HOURS.from, Math.floor(minute / 60) - HOURS_BEFORE_NOW);
  const starts = jobs.map((job) => placeBlock(job, day, timeZone).startMinute);
  const first = starts.length > 0 ? Math.min(...starts) : QUIET_HOUR * 60;
  return Math.max(GRID_HOURS.from, Math.floor(first / 60));
}
