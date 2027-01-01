// Calendar time both apps use (F11): places jobs by the business time zone, never the device's.
// Moved from the phone (B104) so the owner web shares it. Spec: agent-os/specs/2026-12-14-2030-calendar

import type { Calendar, CalendarJob, JobStatus } from "../contract/jobs";
import { dateTimeFormat } from "../format/kept-formats";

export type CalendarView = "day" | "week";

export const MINUTES_PER_DAY = 24 * 60;
const DAY_MS = 86_400_000;

/**
 * Where a job stands in the lists and the calendar (B627, B883): its close when it is done, else its
 * planned start. `plannedStart` is there only when it was done on another business day than planned.
 * Same rule as `jobs.shown_start` and `jobs.planned_other_day`.
 */
export function shownStart(
  job: { status: JobStatus; plannedStart: string; closedAt: string | null },
  timeZone: string,
): { start: string; plannedStart?: string } {
  const { status, plannedStart, closedAt } = job;
  const dayOf = (at: string) => businessClock(new Date(at), timeZone).day;
  if (status !== "done" || closedAt === null) return { start: plannedStart };
  return dayOf(closedAt) === dayOf(plannedStart)
    ? { start: closedAt }
    : { start: closedAt, plannedStart };
}

/** The business's wall clock at `at`: its day (`yyyy-mm-dd`) and minutes since its midnight. */
export function businessClock(at: Date, timeZone: string): { day: string; minute: number } {
  const parts = Object.fromEntries(
    dateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;

/**
 * Where a block sits on `day`: minutes from that day's business midnight, and its length.
 * A done job stands at its close, so its block ends there: the work was before it.
 */
export function placeBlock(
  job: CalendarJob,
  day: string,
  timeZone: string,
): { startMinute: number; minutes: number } {
  const clock = businessClock(new Date(job.start), timeZone);
  const minute = job.status === "done" ? Math.max(0, clock.minute - job.minutes) : clock.minute;
  const startMinute = (dayNumber(clock.day) - dayNumber(day)) * MINUTES_PER_DAY + minute;
  return { startMinute, minutes: job.minutes };
}

/** The red "now" line: minutes since the business midnight when `day` is today there, else null. */
export function nowLine(now: Date, day: string, timeZone: string): number | null {
  const clock = businessClock(now, timeZone);
  return clock.day === day ? clock.minute : null;
}

/** Whole days from one day to a later one: "2026-12-18" to "2026-12-20" is 2. */
export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** `day` plus `count` days (`yyyy-mm-dd`, calendar days, no time zone). */
export const addDays = (day: string, count: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);

/** The arrows: one day, or one week, back (-1) or ahead (1). */
export const shiftDay = (day: string, view: CalendarView, step: -1 | 1): string =>
  addDays(day, view === "week" ? step * 7 : step);

/** Monday of the week `day` is in (the design's week runs M to S). */
export function weekStart(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** What to ask the API for: the day, or the seven days from it, so a Sunday shows what is ahead. */
export const calendarRequest = (
  view: CalendarView,
  day: string,
): { from: string; days: number } => ({
  from: day,
  days: view === "week" ? 7 : 1,
});

/** The asked days with each day's jobs, by the business day a job starts on. */
export function weekDays(calendar: Calendar): { day: string; jobs: CalendarJob[] }[] {
  return Array.from({ length: calendar.days }, (_, i) => {
    const day = addDays(calendar.from, i);
    return {
      day,
      jobs: calendar.jobs.filter(
        (job) => businessClock(new Date(job.start), calendar.timeZone).day === day,
      ),
    };
  });
}

/** The ones that touch each other together, soonest first. */
export function overlapping<T extends { startMinute: number; minutes: number }>(
  spans: readonly T[],
): T[][] {
  const clusters: T[][] = [];
  let end = -Infinity;
  for (const span of [...spans].sort((a, b) => a.startMinute - b.startMinute)) {
    const last = clusters.at(-1);
    if (last && span.startMinute < end) last.push(span);
    else clusters.push([span]);
    end = Math.max(end, span.startMinute + span.minutes);
  }
  return clusters;
}

/** Side by side where one would cover another: which lane each has, and of how many. */
export function lanesOf(
  spans: readonly { id: string; startMinute: number; minutes: number }[],
): Map<string, { lane: number; of: number }> {
  const placed = [...spans].sort((a, b) => a.startMinute - b.startMinute);
  const laneEnds: number[] = [];
  const found = new Map<string, { lane: number; of: number }>();
  let group: string[] = [];
  let groupEnd = -Infinity;
  const closeGroup = () => {
    const of = Math.max(1, ...group.map((id) => (found.get(id)?.lane ?? 0) + 1));
    for (const id of group) found.set(id, { lane: found.get(id)?.lane ?? 0, of });
    group = [];
    laneEnds.length = 0;
  };
  for (const block of placed) {
    if (block.startMinute >= groupEnd) closeGroup();
    let lane = laneEnds.findIndex((end) => end <= block.startMinute);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = block.startMinute + block.minutes;
    found.set(block.id, { lane, of: 1 });
    group.push(block.id);
    groupEnd = Math.max(groupEnd, block.startMinute + block.minutes);
  }
  closeGroup();
  return found;
}

/**
 * Side by side for blocks of one day that overlap: each job gets a lane, and `of` lanes share
 * the width while they overlap. Greedy by start, so the first free lane is taken.
 */
export const lanes = (
  jobs: readonly CalendarJob[],
  day: string,
  timeZone: string,
): Map<string, { lane: number; of: number }> =>
  lanesOf(jobs.map((job) => ({ id: job.id, ...placeBlock(job, day, timeZone) })));

/** Weekdays as lists show them (B195 design): Monday to Sunday, 0 is Sunday. */
export const WEEK_MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0] as const;

/**
 * The next settle-up date (B195): today in the business zone when today is `weekday`
 * (0 Sunday to 6 Saturday), else the next such day. `yyyy-mm-dd`.
 */
export function nextSettleUpOn(weekday: number, now: Date, timeZone: string): string {
  const today = businessClock(now, timeZone).day;
  const todayWeekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  return addDays(today, (weekday - todayWeekday + 7) % 7);
}
