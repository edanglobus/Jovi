// The owner's calendar on Today (F11). The API picks the jobs by the business days; this places
// them in columns and hours by the business time zone, never the phone's.
// Spec: agent-os/specs/2026-12-14-2030-calendar
import { addDays, type Calendar, type CalendarJob, DEFAULT_LOCALE } from "@jovi/shared";
import { t } from "../../i18n";

export type TodayView = "list" | "calendar";
// The pure calendar time code lives in @jovi/shared (B104, shared with the owner web).
export {
  businessClock,
  type CalendarView,
  calendarRequest,
  lanes,
  nowLine,
  placeBlock,
  type StatusLook,
  shiftDay,
  statusLook,
  weekDays,
  weekStart,
} from "@jovi/shared";

/** Every day and week of one business's calendar: another feature that changes a job reads it again (B250). */
export const calendarKey = (businessId: string) => ["calendar", businessId];
export const calendarQueryKey = (businessId: string, from: string, days: number) => [
  ...calendarKey(businessId),
  from,
  days,
];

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
