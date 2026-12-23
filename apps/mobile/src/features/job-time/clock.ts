// Clock words in the business time zone, without the period when it is said once.
import { DEFAULT_LOCALE, formatTime } from "@jovi/shared";

const timeOf = (at: Date, timeZone: string) => formatTime(at, { locale: DEFAULT_LOCALE, timeZone });

/** "3:00", as the design writes it in a tech's line. */
export const shortTime = (at: Date, timeZone: string): string =>
  timeOf(at, timeZone).split(" ")[0] ?? "";

/** "2:30" and "4:00 PM"; both periods when they differ ("11:30 AM", "12:30 PM"). */
export function timeSpan(start: Date, end: Date, timeZone: string): { from: string; to: string } {
  const from = timeOf(start, timeZone);
  const to = timeOf(end, timeZone);
  const period = (text: string) => text.split(" ")[1];
  return { from: period(from) === period(to) ? shortTime(start, timeZone) : from, to };
}
