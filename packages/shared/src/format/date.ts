// Dates and times in the business time zone (time is UTC everywhere else).

export interface DateFormat {
  locale: string;
  /** IANA name of the business time zone, like "America/New_York". */
  timeZone: string;
  show?: "date" | "time" | "dateTime" | "weekdayDate";
}

const styles = {
  date: { dateStyle: "medium" },
  time: { timeStyle: "short" },
  dateTime: { dateStyle: "medium", timeStyle: "short" },
  /** "Tue, Dec 15, 2026": a page header's day. */
  weekdayDate: { weekday: "short", month: "short", day: "numeric", year: "numeric" },
} as const;

/** Shows a UTC time as the business sees it. Throws on an unknown time zone or a bad date. */
export function formatDate(at: string | Date, format: DateFormat): string {
  const { locale, timeZone, show = "dateTime" } = format;
  const when = typeof at === "string" ? new Date(at) : at;
  return new Intl.DateTimeFormat(locale, { ...styles[show], timeZone }).format(when);
}
