// The owner web's calendar (F11, design web dispatch-board "Day by technician"): one business
// day, a column per tech plus Unassigned. The API picks the jobs by the business day; the time
// code is shared with the phone (@jovi/shared). This decides columns, hours, words and states.
// Spec: agent-os/specs/2026-12-14-2350-web-calendar
import {
  businessClock,
  type Calendar,
  type CalendarJob,
  DEFAULT_LOCALE,
  placeBlock,
} from "@jovi/shared";
import { t } from "../../i18n";
import { type PageState, pageState, type QueryView } from "../ui";

export { lanes, nowLine, placeBlock, type StatusLook, shiftDay, statusLook } from "@jovi/shared";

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

/** Hours shown when no job is earlier or later (design: 8 AM to 8 PM). */
export const FIRST_HOUR = 8;
export const LAST_HOUR = 20;

/** The grid's hours: 8 AM to 8 PM, widened to the whole hour of any job outside them. */
export function gridHours(calendar: Calendar): { from: number; to: number } {
  let from = FIRST_HOUR;
  let to = LAST_HOUR;
  for (const job of calendar.jobs) {
    const block = placeBlock(job, calendar.from, calendar.timeZone);
    from = Math.min(from, Math.floor(block.startMinute / 60));
    to = Math.max(to, Math.ceil((block.startMinute + block.minutes) / 60));
  }
  return { from: Math.max(0, from), to: Math.min(24, to) };
}

const dayFormat = (day: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone: "UTC", ...options }).format(
    new Date(`${day}T00:00:00Z`),
  );

/** "Thursday, Dec 11": the asked business day, never the browser's. */
export const dayTitle = (day: string): string =>
  dayFormat(day, { weekday: "long", month: "short", day: "numeric" });

/** "Thursday", for the empty state. */
export const weekdayName = (day: string): string => dayFormat(day, { weekday: "long" });

/** "8 AM", "12 PM" for the hour rail. */
export const hourLabel = (hour: number): string =>
  t(hour % 24 < 12 ? "calendar.hourAm" : "calendar.hourPm", {
    hour: hour % 12 === 0 ? 12 : hour % 12,
  });

/** "2:40 PM" for the now line, from minutes since the business midnight. */
export function timeLabel(minute: number): string {
  const hour = Math.floor(minute / 60);
  return t(hour < 12 ? "calendar.timeAm" : "calendar.timePm", {
    hour: hour % 12 === 0 ? 12 : hour % 12,
    minute: String(minute % 60).padStart(2, "0"),
  });
}

/** Today in the business time zone (the Today button), never the browser's day. */
export const businessToday = (now: Date, timeZone: string): string =>
  businessClock(now, timeZone).day;

/** The browser's own date: the first day asked, before the business time zone is known. */
export const browserDay = (now: Date): string =>
  [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");

/** How often the calendar asks again while it shows (spec: 15 s, as the phone). */
export const CALENDAR_REFRESH_MS = 15_000;

const lostAccess = (errorCode: string | null) =>
  errorCode === "not_found" || errorCode === "permission_denied";

/** Ask again only while the tab is visible and access is not gone. */
export const refreshEvery = (view: {
  visible: boolean;
  errorCode: string | null;
}): number | false => (view.visible && !lostAccess(view.errorCode) ? CALENDAR_REFRESH_MS : false);

/** The page's states: the shared ones, a held day after a failed reload, and no business. */
export type CalendarPageState = PageState | "stale" | "no_access";

/**
 * Which state the calendar shows. A failed reload keeps the held day (offline banner for no
 * connection, stale banner for any other failure), unless access is gone (403, 404).
 */
export function calendarState(query: QueryView): CalendarPageState {
  if (lostAccess(query.errorCode)) return "error";
  const state = pageState(query);
  return state === "error" && query.hasData ? "stale" : state;
}
