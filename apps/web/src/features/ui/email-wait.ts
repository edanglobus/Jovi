import { DEFAULT_LOCALE, formatDate, formatTime } from "@jovi/shared";

/** When a held back email goes out (B525), for "after {time} on {day}": never "tomorrow", as it is a UTC day. */
export function waitTime(until: string, timeZone: string) {
  const zone = { locale: DEFAULT_LOCALE, timeZone };
  return { time: formatTime(until, zone), day: formatDate(until, { ...zone, show: "monthDay" }) };
}
