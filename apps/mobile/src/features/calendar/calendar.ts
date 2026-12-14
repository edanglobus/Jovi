// The owner's calendar on Today (F11). The API picks the jobs by the business days; this places
// them in columns and hours by the business time zone, never the phone's.
// Spec: agent-os/specs/2026-12-14-2030-calendar
import { type Calendar, type CalendarJob, DEFAULT_LOCALE } from "@jovi/shared";
import { t } from "../../i18n";

export type TodayView = "list" | "calendar";
export type CalendarView = "day" | "week";

/** Today's List / Calendar switch shows only to someone who sees every job. */
export const todayViews = (actions: readonly string[]): TodayView[] =>
  actions.includes("job.view_all") ? ["list", "calendar"] : [];

export interface DayColumn {
  /** null = Unassigned (not taken yet). */
  techId: string | null;
  name: string;
  jobs: CalendarJob[];
}

/** Unassigned first, then one column per tech in the API's order (by name), jobs or not. */
export function dayColumns(calendar: Calendar): DayColumn[] {
  const of = (techId: string | null) => calendar.jobs.filter((job) => job.techId === techId);
  return [
    { techId: null, name: t("calendar.unassigned"), jobs: of(null) },
    ...calendar.techs.map((tech) => ({ techId: tech.id, name: tech.name, jobs: of(tech.id) })),
  ];
}

export const isEmptyCalendar = (calendar: Calendar): boolean => calendar.jobs.length === 0;

const MINUTES_PER_DAY = 24 * 60;
const DAY_MS = 86_400_000;

/** The business's wall clock at `at`: its day (`yyyy-mm-dd`) and minutes since its midnight. */
export function businessClock(at: Date, timeZone: string): { day: string; minute: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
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

/** Where a block sits on `day`: minutes from that day's business midnight, and its length. */
export function placeBlock(
  job: CalendarJob,
  day: string,
  timeZone: string,
): { startMinute: number; minutes: number } {
  const clock = businessClock(new Date(job.start), timeZone);
  const startMinute = (dayNumber(clock.day) - dayNumber(day)) * MINUTES_PER_DAY + clock.minute;
  return { startMinute, minutes: job.minutes };
}

/** The red "now" line: minutes since the business midnight when `day` is today there, else null. */
export function nowLine(now: Date, day: string, timeZone: string): number | null {
  const clock = businessClock(now, timeZone);
  return clock.day === day ? clock.minute : null;
}

const addDays = (day: string, count: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);

/** The arrows: one day, or one week, back (-1) or ahead (1). */
export const shiftDay = (day: string, view: CalendarView, step: -1 | 1): string =>
  addDays(day, view === "week" ? step * 7 : step);

/** Monday of the week `day` is in (the design's week runs M to S). */
export function weekStart(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** What to ask the API for: the day, or Monday to Sunday of its week. */
export const calendarRequest = (view: CalendarView, day: string): { from: string; days: number } =>
  view === "week" ? { from: weekStart(day), days: 7 } : { from: day, days: 1 };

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

/**
 * Side by side for blocks of one day that overlap: each job gets a lane, and `of` lanes share
 * the width while they overlap. Greedy by start, so the first free lane is taken.
 */
export function lanes(
  jobs: readonly CalendarJob[],
  day: string,
  timeZone: string,
): Map<string, { lane: number; of: number }> {
  const placed = jobs
    .map((job) => ({ job, ...placeBlock(job, day, timeZone) }))
    .sort((a, b) => a.startMinute - b.startMinute);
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
    found.set(block.job.id, { lane, of: 1 });
    group.push(block.job.id);
    groupEnd = Math.max(groupEnd, block.startMinute + block.minutes);
  }
  closeGroup();
  return found;
}

/** The legend's five looks; each maps to token colors in the screen. */
export type StatusLook = "offered" | "scheduled" | "on_the_way" | "in_progress" | "closed";

export function statusLook(status: CalendarJob["status"]): StatusLook {
  switch (status) {
    case "new":
    case "offered":
      return "offered";
    case "accepted":
      return "scheduled";
    case "on_the_way":
      return "on_the_way";
    case "arrived":
      return "in_progress";
    default:
      return "closed";
  }
}

/** "Thu, Dec 11" for a day. */
export const dayTitle = (day: string): string =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(`${day}T00:00:00Z`));

const monthDay = (day: string, show: "monthDay" | "day"): string =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone: "UTC",
    ...(show === "monthDay" ? { month: "short" } : {}),
    day: "numeric",
  }).format(new Date(`${day}T00:00:00Z`));

/** "Dec 8 – 14" for a week from Monday ("Dec 29 – Jan 4" across months). */
export function weekTitle(from: string): string {
  const to = addDays(from, 6);
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return t("calendar.weekRange", {
    from: monthDay(from, "monthDay"),
    to: monthDay(to, sameMonth ? "day" : "monthDay"),
  });
}

/** One letter for the week header: "M", "T"... */
export const weekdayLetter = (day: string): string =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone: "UTC", weekday: "narrow" }).format(
    new Date(`${day}T00:00:00Z`),
  );

/** The day of the month: "8". */
export const dayOfMonth = (day: string): string => String(Number(day.slice(8, 10)));

/** "8a", "12p" for the hour rail. */
export const hourLabel = (hour: number): string =>
  t(hour < 12 ? "calendar.hourAm" : "calendar.hourPm", { hour: hour % 12 === 0 ? 12 : hour % 12 });

/** How often the calendar asks again while it shows (spec: 15 s). */
export const CALENDAR_REFRESH_MS = 15_000;

const lostAccess = (errorCode: string | null) =>
  errorCode === "not_found" || errorCode === "permission_denied";

/** Ask again only while the calendar is on screen, the app is in front and access is not gone. */
export const refreshEvery = (view: {
  appActive: boolean;
  focused: boolean;
  errorCode: string | null;
}): number | false =>
  view.appActive && view.focused && !lostAccess(view.errorCode) ? CALENDAR_REFRESH_MS : false;

export type CalendarState = "loading" | "offline" | "failed" | "ready";

/** A failed reload keeps the last read, unless access is gone (403 or 404). */
export function calendarState(query: {
  isPending: boolean;
  hasData: boolean;
  errorCode: string | null;
}): CalendarState {
  if (lostAccess(query.errorCode)) return "failed";
  if (query.hasData) return "ready";
  if (query.isPending) return "loading";
  return query.errorCode === "service_unavailable" ? "offline" : "failed";
}
