// "When does it start?" of New job, the same on the phone and the web (B1033, B1034): a small month, and a clock
// that turns in steps of 5 minutes. All of it is the business's own wall clock, never the phone's.
// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes
import { addDays, businessClock, businessTimeToUtc } from "./calendar";
import { isClock24 } from "./format/clock";
import type { WhenPart } from "./new-job-when";

export const MINUTE_STEP = 5;
const HOUR = 60;
const DAY = 24 * HOUR;
const NOON = 12;

/** A day of the business (`yyyy-mm-dd`) and the minutes since its midnight. */
export interface WallClock {
  day: string;
  minute: number;
}

const stepAfter = ({ day, minute }: WallClock, step: number): WallClock => {
  const next = (Math.floor(minute / step) + 1) * step;
  return next >= DAY ? { day: addDays(day, 1), minute: next - DAY } : { day, minute: next };
};

/** Where Other time opens: on the time it has, else on the next whole hour. */
export function timeToOpen(part: WhenPart, now: Date, timeZone: string): WallClock {
  if (part.when !== "now" && part.scheduledAt !== null) {
    const { day, minute } = businessClock(new Date(part.scheduledAt), timeZone);
    return { day, minute: Math.floor(minute / MINUTE_STEP) * MINUTE_STEP };
  }
  return stepAfter(businessClock(now, timeZone), HOUR);
}

/** What was picked, in UTC. One that has passed goes to the next 5 minutes: a job can't be booked in the past. */
export function timeAhead({ day, minute }: WallClock, now: Date, timeZone: string): string {
  const at = businessTimeToUtc(day, minute, timeZone);
  if (at.getTime() > now.getTime()) return at.toISOString();
  const next = stepAfter(businessClock(now, timeZone), MINUTE_STEP);
  return businessTimeToUtc(next.day, next.minute, timeZone).toISOString();
}

/** The clock as three turning lists; `half` is null on a 24-hour clock. */
export interface ClockParts {
  hour: number;
  minute: number;
  half: "AM" | "PM" | null;
}

/** By the clock the person picked (B1040). */
export function clockParts(minute: number, is24 = isClock24()): ClockParts {
  const hour = Math.floor(minute / HOUR);
  const rest = minute % HOUR;
  if (is24) return { hour, minute: rest, half: null };
  return { hour: hour % NOON || NOON, minute: rest, half: hour < NOON ? "AM" : "PM" };
}

export const minuteOf = ({ hour, minute, half }: ClockParts): number =>
  (half === null ? hour : (hour % NOON) + (half === "PM" ? NOON : 0)) * HOUR + minute;

export const clockHours = (is24 = isClock24()): readonly number[] =>
  Array.from({ length: is24 ? 24 : NOON }, (_, index) => (is24 ? index : index || NOON));

export const CLOCK_MINUTES: readonly number[] = Array.from(
  { length: HOUR / MINUTE_STEP },
  (_, index) => index * MINUTE_STEP,
);

export interface PickMonth {
  /** `yyyy-mm`. */
  month: string;
  /** Empty places before day 1, in a week that starts on Monday. */
  startsAfter: number;
  days: { day: string; date: number; isToday: boolean; isPast: boolean }[];
  /** The month before has no day left to pick. */
  isFirst: boolean;
}

const monthOfDay = (day: string): string => day.slice(0, 7);
const utcMonth = (month: string, more = 0): Date => {
  const [year = 0, number = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + more, 1));
};

export const addMonths = (month: string, more: number): string =>
  monthOfDay(utcMonth(month, more).toISOString());

/** The month to pick a day in. `today` is the business's. */
export function pickMonth(month: string, today: string): PickMonth {
  const first = utcMonth(month);
  const length = Math.round((utcMonth(month, 1).getTime() - first.getTime()) / 86_400_000);
  return {
    month,
    startsAfter: (first.getUTCDay() + 6) % 7,
    days: Array.from({ length }, (_, index) => {
      const day = `${month}-${String(index + 1).padStart(2, "0")}`;
      return { day, date: index + 1, isToday: day === today, isPast: day < today };
    }),
    isFirst: month <= monthOfDay(today),
  };
}
