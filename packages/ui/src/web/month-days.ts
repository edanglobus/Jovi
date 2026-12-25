// The days a DatePicker draws. A day is "yyyy-mm-dd" with no time zone; words come at noon UTC, so no
// zone can move them. Weeks run Monday to Sunday, as in the app's calendar.
import { addDays, DEFAULT_LOCALE, weekStart } from "@jovi/shared";

const at = (day: string) => new Date(`${day}T12:00:00Z`);
const words = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone: "UTC", ...options }).format(at(day));

export const monthOf = (day: string): string => day.slice(0, 7);

/** The month `count` months later, as its first day. */
export function addMonths(day: string, count: number): string {
  const first = at(`${monthOf(day)}-01`);
  first.setUTCMonth(first.getUTCMonth() + count);
  return first.toISOString().slice(0, 10);
}

/** The same date `count` months later; the last of a shorter month. */
export function sameDateIn(day: string, count: number): string {
  const first = addMonths(day, count);
  const last = addDays(addMonths(first, 1), -1);
  const wanted = `${monthOf(first)}-${day.slice(8)}`;
  return wanted > last ? last : wanted;
}

/** Whole weeks around the month `day` is in. */
export function monthWeeks(day: string): string[][] {
  const first = `${monthOf(day)}-01`;
  const next = addMonths(first, 1);
  const weeks: string[][] = [];
  for (let monday = weekStart(first); monday < next; monday = addDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(monday, index)));
  }
  return weeks;
}

/** "Today, Dec 25" or "Sun, Dec 27", with the year when it is not `today`'s. */
export function dayText(day: string, today: string, todayWord: string): string {
  if (day === today) return `${todayWord}, ${words(day, { month: "short", day: "numeric" })}`;
  return words(day, {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }),
  });
}
/** "Saturday, December 27, 2026", read aloud on a day. */
export const fullDayText = (day: string): string => words(day, { dateStyle: "full" });
export const monthText = (day: string): string => words(day, { month: "long", year: "numeric" });
/** "Mon" of a day. */
export const weekdayText = (day: string): string => words(day, { weekday: "short" });
