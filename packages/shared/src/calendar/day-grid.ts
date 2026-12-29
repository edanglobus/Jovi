// The hours of one day drawn as a grid, a column for each tech, on the web and on the phone.
// Specs: agent-os/specs/2026-12-23-1500-web-calendar-v4 and 2026-12-28-1400-servlex-look
import type { Calendar } from "../contract/jobs";
import { businessClock, nowLine, placeBlock } from "./calendar";

/** Hours shown when no job is earlier or later (design: 8 AM to 8 PM). */
const FIRST_HOUR = 8;
const LAST_HOUR = 20;

/** One day of the days that were read: the week line and the day come from one read. */
export function calendarDay(week: Calendar, day: string): Calendar {
  const { timeZone } = week;
  const jobs = week.jobs.filter((job) => businessClock(new Date(job.start), timeZone).day === day);
  return { ...week, from: day, days: 1, jobs };
}

/**
 * The Day grid's hours: 8 AM to 8 PM, widened to the whole hour of any job outside them. Today they also
 * hold the current hour and the next one, so a late evening has its line and room to add a job.
 * `leastMinutes`: how tall a short job is drawn, so the last one is not cut.
 */
export function gridHours(
  calendar: Calendar,
  now: Date,
  leastMinutes = 0,
): { from: number; to: number } {
  const minute = nowLine(now, calendar.from, calendar.timeZone);
  const hour = minute === null ? null : Math.floor(minute / 60);
  let from = Math.min(FIRST_HOUR, hour ?? FIRST_HOUR);
  let to = Math.max(LAST_HOUR, (hour ?? 0) + 2);
  for (const job of calendar.jobs) {
    const block = placeBlock(job, calendar.from, calendar.timeZone);
    from = Math.min(from, Math.floor(block.startMinute / 60));
    to = Math.max(to, Math.ceil((block.startMinute + Math.max(block.minutes, leastMinutes)) / 60));
  }
  return { from: Math.max(0, from), to: Math.min(24, to) };
}
