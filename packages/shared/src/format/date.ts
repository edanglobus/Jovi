// Dates and times in the business time zone (time is UTC everywhere else).
import { dateTimeFormat } from "./kept-formats";

export interface DateFormat {
  locale: string;
  /** IANA name of the business time zone, like "America/New_York". */
  timeZone: string;
  show?: "date" | "time" | "dateTime" | "weekdayDate" | "longDate" | "monthDay";
}

const styles = {
  date: { dateStyle: "medium" },
  time: { timeStyle: "short" },
  dateTime: { dateStyle: "medium", timeStyle: "short" },
  /** "December 15, 2026": in a sentence of a document. */
  longDate: { dateStyle: "long" },
  /** "Dec 15": a day close to today. */
  monthDay: { month: "short", day: "numeric" },
  /** "Tue, Dec 15, 2026": a page header's day. */
  weekdayDate: { weekday: "short", month: "short", day: "numeric", year: "numeric" },
} as const;

/** Shows a UTC time as the business sees it. Throws on an unknown time zone or a bad date. */
export function formatDate(at: string | Date, format: DateFormat): string {
  const { locale, timeZone, show = "dateTime" } = format;
  const when = typeof at === "string" ? new Date(at) : at;
  return dateTimeFormat(locale, { ...styles[show], timeZone }).format(when);
}

/**
 * "6:00 PM" in the business zone with plain spaces (ICU's narrow no-break space differs by
 * phone), for times that sit inside sentences and chips.
 */
export function formatTime(at: string | Date, format: Omit<DateFormat, "show">): string {
  return formatDate(at, { ...format, show: "time" }).replace(/\s/g, " ");
}

/** "Fri, Dec 25" for a calendar day (`yyyy-mm-dd`, already in the business zone). */
export function formatDay(day: string, locale: string): string {
  return dateTimeFormat(locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

/** "Monday, December 28" for a calendar day, over the title of a page (B899). */
export function formatLongDay(day: string, locale: string): string {
  return dateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

/** A Sunday (Jan 1, 2023): weekday N is N days after it. */
const A_SUNDAY = Date.UTC(2023, 0, 1);
const DAY_MS = 86_400_000;

/** "Friday" for 5 (0 Sunday to 6 Saturday). */
export function weekdayName(weekday: number, locale: string): string {
  return dateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(
    new Date(A_SUNDAY + weekday * DAY_MS),
  );
}
