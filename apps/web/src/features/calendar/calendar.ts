// The owner web's calendar (F11, design web dispatch-board "Day by technician"): one business
// day, a column per tech plus Unassigned. The API picks the jobs by the business day; the time
// code is shared with the phone (@jovi/shared). This decides columns, hours, words and states.
// Spec: agent-os/specs/2026-12-14-2350-web-calendar
import {
  addDays,
  businessClock,
  type Calendar,
  type CalendarJob,
  type CalendarView,
  type Cents,
  DEFAULT_LOCALE,
  formatMoney,
  placeBlock,
  weekStart,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { type PageState, pageState, type QueryView } from "../ui";

export {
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
    ...calendar.techs.map((tech) => ({
      techId: tech.id,
      name: personName(tech.name),
      jobs: of(tech.id),
    })),
  ];
}

/** Hours shown when no job is earlier or later (design: 8 AM to 8 PM). */
export const FIRST_HOUR = 8;
export const LAST_HOUR = 20;

/** The business day a job starts on (its column in the Week view). */
export const startDay = (calendar: Calendar, job: CalendarJob): string =>
  businessClock(new Date(job.start), calendar.timeZone).day;

/** 8 AM to 8 PM, widened to the whole hour of any job outside them (each in its start day). */
function hoursOf(calendar: Calendar, dayOf: (job: CalendarJob) => string) {
  let from = FIRST_HOUR;
  let to = LAST_HOUR;
  for (const job of calendar.jobs) {
    const block = placeBlock(job, dayOf(job), calendar.timeZone);
    from = Math.min(from, Math.floor(block.startMinute / 60));
    to = Math.max(to, Math.ceil((block.startMinute + block.minutes) / 60));
  }
  return { from: Math.max(0, from), to: Math.min(24, to) };
}

/** The Day grid's hours. */
export const gridHours = (calendar: Calendar): { from: number; to: number } =>
  hoursOf(calendar, () => calendar.from);

/** The Week grid's hours: the same rule over the jobs of all seven days. */
export const weekHours = (calendar: Calendar): { from: number; to: number } =>
  hoursOf(calendar, (job) => startDay(calendar, job));

/** Only one tech's jobs (null = All techs, Unassigned included). Client side, from `techs`. */
export const byTech = (calendar: Calendar, techId: string | null): Calendar =>
  techId === null
    ? calendar
    : { ...calendar, jobs: calendar.jobs.filter((job) => job.techId === techId) };

/** The picked tech, or All techs (null) when the shown week does not list them. */
export const keptTech = (calendar: Calendar | undefined, techId: string | null): string | null =>
  calendar && techId !== null && !calendar.techs.some((tech) => tech.id === techId) ? null : techId;

const dayFormat = (day: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone: "UTC", ...options }).format(
    new Date(`${day}T00:00:00Z`),
  );

/** "Thursday, Dec 11": the asked business day, never the browser's. */
export const dayTitle = (day: string): string =>
  dayFormat(day, { weekday: "long", month: "short", day: "numeric" });

/** "Thursday", for the empty state. */
export const weekdayName = (day: string): string => dayFormat(day, { weekday: "long" });

/** "Dec 8 – 14", or "Dec 29 – Jan 4" across months: the week from Monday `from`. */
export function weekTitle(from: string): string {
  const to = addDays(from, 6);
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return t("calendar.weekRange", {
    from: dayFormat(from, { month: "short", day: "numeric" }),
    to: dayFormat(to, sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" }),
  });
}

export interface WeekHead {
  day: string;
  /** "MON" */
  weekday: string;
  /** "8" */
  date: string;
  /** Business today (circled in the design). */
  today: boolean;
}

/** The seven day heads from Monday `from`; `today` is the business day. */
export const weekHeads = (from: string, today: string): WeekHead[] =>
  Array.from({ length: 7 }, (_, i) => {
    const day = addDays(from, i);
    return {
      day,
      weekday: dayFormat(day, { weekday: "short" }).toUpperCase(),
      date: dayFormat(day, { day: "numeric" }),
      today: day === today,
    };
  });

/** "9:30", "3:00" (no AM / PM, as the design's week blocks and now line). */
export const shortTime = (minute: number): string =>
  t("calendar.timeShort", {
    hour: Math.floor(minute / 60) % 12 === 0 ? 12 : Math.floor(minute / 60) % 12,
    minute: String(minute % 60).padStart(2, "0"),
  });

/** A week block's second line: "Mike · 9:30" or "Unassigned · 3:00" (start in business time). */
export function weekBlockLine(calendar: Calendar, job: CalendarJob): string {
  const tech = calendar.techs.find((one) => one.id === job.techId);
  const { startMinute } = placeBlock(job, startDay(calendar, job), calendar.timeZone);
  return t("calendar.blockLine", {
    who: tech ? personName(tech.name) : t("calendar.unassigned"),
    time: shortTime(startMinute),
  });
}

/** "offered to 2" while offers are open (no price then), else the price, else "". */
function offerOrPrice(job: CalendarJob): string {
  if (job.status === "offered" && job.offeredTo > 0)
    return t("calendar.assign.offeredTo", { count: job.offeredTo });
  if (job.quotedPriceCents === null) return "";
  return formatMoney(job.quotedPriceCents as Cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true });
}

/**
 * A Day block's second line: "Sunset Park · $120" or "Bay Ridge · offered to 2". Only the part
 * there is when the address is hidden ("") or there is no price.
 */
export function dayBlockLine(job: CalendarJob): string {
  const what = offerOrPrice(job);
  if (job.address === "" || what === "") return job.address || what;
  return t("calendar.dayBlockLine", { place: job.address, what });
}

/**
 * The first day the toolbar shows and moves from: the held calendar's, else the asked day (the
 * toolbar stays on a load error). The Week's is its Monday.
 */
export const shownDay = (
  view: CalendarView,
  calendar: Calendar | undefined,
  day: string,
): string => (view === "week" ? weekStart(calendar?.from ?? day) : (calendar?.from ?? day));

/** The toolbar title: "Thursday, Dec 11" (Day) or "Dec 8 – 14" (Week). */
export const toolbarTitle = (view: CalendarView, shown: string): string =>
  view === "week" ? weekTitle(shown) : dayTitle(shown);

/** "8 AM", "12 PM" for the hour rail. */
export const hourLabel = (hour: number): string =>
  t(hour % 24 < 12 ? "calendar.hourAm" : "calendar.hourPm", {
    hour: hour % 12 === 0 ? 12 : hour % 12,
  });

/** "2:40 PM" for the now line: the shared assign time (B263). */
export { timeLabel } from "../ui";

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
