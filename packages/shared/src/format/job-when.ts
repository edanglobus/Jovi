// When a job is, as people say it. Spec: agent-os/specs/2027-01-02-0800-built-app-review
import { addDays, businessClock } from "../calendar/calendar";
import { formatLongDay, formatTime, weekdayName } from "./date";

export interface DayWords {
  today: string;
  tomorrow: string;
}

const WEEK = 7;

/** "Today, 8:15 PM", "Tomorrow, 8:00 AM", "Sunday, 9:00 AM" in the next days, else "Wednesday, January 6, 2:00 PM". */
export function jobWhen(
  scheduledAt: string,
  {
    now,
    timeZone,
    locale,
    words,
  }: { now: Date; timeZone: string; locale: string; words: DayWords },
): string {
  const { day } = businessClock(new Date(scheduledAt), timeZone);
  const today = businessClock(now, timeZone).day;
  const time = formatTime(scheduledAt, { locale, timeZone });
  const say = (name: string) => `${name}, ${time}`;
  if (day === today) return say(words.today);
  if (day === addDays(today, 1)) return say(words.tomorrow);
  const isNear = day > today && day < addDays(today, WEEK);
  return say(
    isNear
      ? weekdayName(new Date(`${day}T00:00:00Z`).getUTCDay(), locale)
      : formatLongDay(day, locale),
  );
}
