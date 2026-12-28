// Days and times of a job's page, in the zone of its business.
import { businessClock } from "@jovi/shared";
import { t } from "../../i18n";
import { commas, dayAhead, dayText, timeText } from "../job-words";

export interface Zone {
  /** IANA zone of the business. */
  timeZone: string;
  /** What "today" is: now, or the day a job was closed. */
  now: Date;
}

const dayOf = (at: string | Date, timeZone: string) => businessClock(new Date(at), timeZone).day;

export const isSameDay = (at: string, { now, timeZone }: Zone): boolean =>
  dayOf(at, timeZone) === dayOf(now, timeZone);

/** "Today, 2:10 PM", "Tomorrow, 2:10 PM", "Thu, Dec 31, 2:10 PM". */
export function whenWords(at: string, zone: Zone): string {
  const { now, timeZone } = zone;
  const day = isSameDay(at, zone)
    ? t("day.title")
    : dayAhead(dayOf(at, timeZone), dayOf(now, timeZone));
  return commas([day, timeText(at, timeZone)]);
}

/** "2:10 PM", with its day when that is not today. */
export const timeOrDay = (at: string, zone: Zone): string => {
  const time = timeText(at, zone.timeZone);
  return isSameDay(at, zone) ? time : commas([dayText(at, zone.timeZone), time]);
};
