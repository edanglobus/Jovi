// "Today 10:30 AM", or the date and time on another day, for the job page (B369) and the canceled
// page (B244).
import {
  businessClock,
  type DateFormat,
  DEFAULT_LOCALE,
  formatDate,
  formatTime,
} from "@jovi/shared";
import { t } from "../../i18n";

/** The phone's own zone right now: "Today" is the tech's today, also after they travel (B556). */
export const phoneZone = (): DateFormat => ({
  locale: DEFAULT_LOCALE,
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
});

/** The day of a time in the zone, as YYYY-MM-DD, to tell the phone's today. */
const dayOf = (at: string | Date, timeZone: string): string =>
  businessClock(new Date(at), timeZone).day;

export const onToday = (at: string, zone: DateFormat, now: Date): boolean =>
  dayOf(at, zone.timeZone) === dayOf(now, zone.timeZone);

/** Plain spaces: ICU's narrow no-break space before AM differs by phone. */
export const dateAndTime = (at: string, zone: DateFormat): string =>
  formatDate(at, { ...zone, show: "dateTime" }).replace(/\s/g, " ");

export const whenText = (at: string, zone: DateFormat, now: Date): string =>
  onToday(at, zone, now)
    ? t("techJob.today", { time: formatTime(at, zone) })
    : dateAndTime(at, zone);
