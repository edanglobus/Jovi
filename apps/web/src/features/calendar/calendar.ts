// The owner web's calendar (F11, design v4 web-calendar): which day or week, its columns, hours,
// titles and states. The API picks the jobs by the business day; the time code is shared with the
// phone (@jovi/shared). What a job says is in blocks.ts.
// Specs: agent-os/specs/2026-12-14-2350-web-calendar, agent-os/specs/2026-12-23-1500-web-calendar-v4
import {
  addDays,
  businessClock,
  type Calendar,
  type CalendarJob,
  type CalendarView,
  DEFAULT_LOCALE,
  isGoneCode,
  nowLine,
  placeBlock,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { heldState, type PageState, type QueryView } from "../ui";

export {
  type CalendarView,
  calendarRequest,
  lanes,
  nowLine,
  placeBlock,
  shiftDay,
  weekDays,
} from "@jovi/shared";

/** The second part of the calendar's query keys, after "jobs". */
export const CALENDAR = "calendar";

export interface DayColumn {
  /** null = Needs a tech (not taken yet). */
  techId: string | null;
  name: string;
  /** When `name` is "You". */
  fullName?: string;
  jobs: CalendarJob[];
}

/** Needs a tech first, then one column per tech in the API's order (by name), jobs or not. */
export function dayColumns(calendar: Calendar): DayColumn[] {
  const of = (techId: string | null) => calendar.jobs.filter((job) => job.techId === techId);
  return [
    { techId: null, name: t("status.needs_tech"), jobs: of(null) },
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

/**
 * The Day grid's hours: 8 AM to 8 PM, widened to the whole hour of any job outside them. Today they also
 * hold the current hour and the next one, so a late evening has its line and room to add a job.
 */
export function gridHours(calendar: Calendar, now: Date): { from: number; to: number } {
  const minute = nowLine(now, calendar.from, calendar.timeZone);
  const hour = minute === null ? null : Math.floor(minute / 60);
  let from = Math.min(FIRST_HOUR, hour ?? FIRST_HOUR);
  let to = Math.max(LAST_HOUR, (hour ?? 0) + 2);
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

/** "Thursday, December 11": the asked business day, never the browser's. */
export const dayTitle = (day: string): string =>
  dayFormat(day, { weekday: "long", month: "long", day: "numeric" });

/** "December 8 to 14", or "December 29 to January 4" across months: the seven days from `from`. */
export function weekTitle(from: string): string {
  const to = addDays(from, 6);
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return t("calendar.weekRange", {
    from: dayFormat(from, { month: "long", day: "numeric" }),
    to: dayFormat(to, sameMonth ? { day: "numeric" } : { month: "long", day: "numeric" }),
  });
}

export interface WeekHead {
  day: string;
  /** "Mon", or "Today". */
  weekday: string;
  /** "8" */
  date: string;
  isToday: boolean;
}

/** The seven day heads from `from`; `today` is the business day. */
export const weekHeads = (from: string, today: string): WeekHead[] =>
  Array.from({ length: 7 }, (_, i) => {
    const day = addDays(from, i);
    return {
      day,
      weekday: day === today ? t("calendar.today") : dayFormat(day, { weekday: "short" }),
      date: dayFormat(day, { day: "numeric" }),
      isToday: day === today,
    };
  });

/** "5:15", no AM / PM: a tech's head ("free until 5:15"). */
export const shortTime = (minute: number): string =>
  t("calendar.timeShort", {
    hour: Math.floor(minute / 60) % 12 === 0 ? 12 : Math.floor(minute / 60) % 12,
    minute: String(minute % 60).padStart(2, "0"),
  });

/**
 * The first day the toolbar shows and moves from: the held calendar's, else the asked day (the
 * toolbar stays on a load error).
 */
export const shownDay = (calendar: Calendar | undefined, day: string): string =>
  calendar?.from ?? day;

/** Beside the Day / Week switch in a phone's window: "Sun, Dec 27" or "Dec 27 to Jan 2". */
function shortTitle(view: CalendarView, shown: string): string {
  const short = { month: "short", day: "numeric" } as const;
  if (view === "day") return dayFormat(shown, { weekday: "short", ...short });
  return t("calendar.weekRange", {
    from: dayFormat(shown, short),
    to: dayFormat(addDays(shown, 6), short),
  });
}

/** The toolbar title: "Thursday, December 11" (Day) or "December 8 to 14" (Week). */
export const toolbarTitle = (view: CalendarView, shown: string, isShort = false): string => {
  if (isShort) return shortTitle(view, shown);
  return view === "week" ? weekTitle(shown) : dayTitle(shown);
};

/** "8 AM", "12 PM" for the hour rail. */
export const hourLabel = (hour: number): string =>
  t(hour % 24 < 12 ? "calendar.hourAm" : "calendar.hourPm", {
    hour: hour % 12 === 0 ? 12 : hour % 12,
  });

/** "2:40 PM" for the now line: the shared assign time (B263). */
export { timeLabel } from "../ui";

/** The day asked for: the picked one, else today where the business is, once that is known. */
export const askedDay = (picked: string | null, zone: string | null, now: Date): string =>
  picked ?? (zone ? businessClock(now, zone).day : browserDay(now));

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

/** Ask again only while the tab is visible and access is not gone. */
export const refreshEvery = (view: {
  visible: boolean;
  errorCode: string | null;
}): number | false => (view.visible && !isGoneCode(view.errorCode) ? CALENDAR_REFRESH_MS : false);

/** The page's states: the shared ones, a held day after a failed reload, and no business. */
export type CalendarPageState = PageState | "stale" | "no_access";

/**
 * Which state the calendar shows. A failed reload keeps the held day (offline banner for no
 * connection, stale banner for any other failure), unless access is gone (403, 404).
 */
export const calendarState = (query: QueryView): CalendarPageState => heldState(query);
