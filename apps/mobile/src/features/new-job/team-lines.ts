// The team on Who goes (B1035): each one's day as a line, where this job would be, and until when they are busy.
// Plain, so vitest can test it. Who is free the API says (../who.ts); this only shows it.
// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes
import {
  businessClock,
  type Calendar,
  DEFAULT_LOCALE,
  formatTime,
  MINUTES_PER_DAY,
  pieceColor,
  placedJobs,
} from "@jovi/shared";
import type { TeamDay, TeamHoursProps } from "@jovi/ui";
import { t } from "../../i18n";

const HOUR = 60;
/** What fits a phone, with the job in the middle. */
const SHOWN = 10 * HOUR;
/** Nearer than this to the job's own hour, the words would touch. */
const ROOM = 2.5 * HOUR;
const LEAST_WIDTH = 6;

export interface JobPlace {
  /** UTC. */
  start: string;
  minutes: number;
  isNow: boolean;
}

interface Hours {
  day: string;
  from: number;
  /** Minutes since midnight. */
  at: number;
}

function hoursOf({ start }: JobPlace, timeZone: string): Hours {
  const { day, minute } = businessClock(new Date(start), timeZone);
  const from = Math.floor(minute / HOUR) * HOUR - SHOWN / 2;
  return { day, at: minute, from: Math.max(0, Math.min(MINUTES_PER_DAY - SHOWN, from)) };
}

const percent = (minutes: number): number => (minutes / SHOWN) * 100;

/** From and to inside the hours that show; null: outside them. */
function inside(from: number, start: number, minutes: number) {
  const first = Math.max(start, from);
  const last = Math.min(start + minutes, from + SHOWN);
  return last > first ? { start: percent(first - from), width: percent(last - first) } : null;
}

/** The day of one person. */
export function teamDay(
  techId: string,
  calendar: Calendar,
  { job, now }: { job: JobPlace; now: Date },
): TeamDay {
  const { timeZone } = calendar;
  const { day, from, at } = hoursOf(job, timeZone);
  const clock = businessClock(now, timeZone);
  const isShown = clock.day === day && clock.minute >= from && clock.minute <= from + SHOWN;
  const own = inside(from, at, job.minutes) ?? { start: percent(at - from), width: 0 };
  return {
    parts: placedJobs({ day, timeZone }, calendar).flatMap((one) => {
      const place = one.job.techId === techId && inside(from, one.startMinute, one.minutes);
      return place ? [{ id: one.job.id, color: pieceColor(one.job.status), ...place }] : [];
    }),
    job: { start: own.start, width: Math.min(100 - own.start, Math.max(LEAST_WIDTH, own.width)) },
    now: isShown && !job.isNow ? percent(clock.minute - from) : null,
  };
}

const isOpen = ({ status }: { status: string }) => status !== "done" && status !== "canceled";

/** Until when they are on a job at this job's time; null: on none, or it should have ended. */
export function busyUntil(techId: string, calendar: Calendar, job: JobPlace): string | null {
  const from = Date.parse(job.start);
  const to = from + job.minutes * 60_000;
  let end = from;
  // A job right after another one keeps them busy on.
  for (const one of [...calendar.jobs].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))) {
    if (one.techId !== techId || !isOpen(one)) continue;
    const start = Date.parse(one.start);
    const last = start + one.minutes * 60_000;
    if (start < Math.max(to, end) && last > end) end = last;
  }
  return end > from ? new Date(end).toISOString() : null;
}

/** "5 PM", "5:15 PM". */
const hourWords = (at: string, timeZone: string): string =>
  formatTime(at, { locale: DEFAULT_LOCALE, timeZone }).replace(/:00(?=\s?[AP]M$)/, "");

/** "Busy until 4:45": of the same day, so AM or PM is clear. */
export const busyWords = (until: string | null, timeZone: string): string =>
  until === null
    ? t("newJob.page.busy")
    : t("newJob.page.busyUntil", {
        time: formatTime(until, { locale: DEFAULT_LOCALE, timeZone }).replace(/\s?[AP]M$/, ""),
      });

/** The hours under the lines: the job's own, and one near each end. */
export function teamHours(job: JobPlace, timeZone: string): TeamHoursProps["hours"] {
  const { from, at } = hoursOf(job, timeZone);
  const start = Date.parse(job.start);
  const wordsAt = (minute: number) =>
    hourWords(new Date(start + (minute - at) * 60_000).toISOString(), timeZone);
  const ends = [from, from + 8 * HOUR].filter((minute) => Math.abs(minute - at) > ROOM);
  return [
    ...ends.map((minute) => ({
      text: wordsAt(minute),
      at: percent(minute - from),
      isJob: false,
    })),
    {
      text: job.isNow ? t("newJob.when.now") : wordsAt(at),
      at: percent(at - from),
      isJob: true,
    },
  ];
}
