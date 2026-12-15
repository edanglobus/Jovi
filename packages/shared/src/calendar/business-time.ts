// A wall time the owner picks in the business time zone, turned into the UTC time we store.
// Spec: agent-os/specs/2026-12-14-2355-schedule-time
import { businessClock } from "./calendar";

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const HALF_DAY_MS = DAY_MS / 2;

/** The wall time `day` + `minute` as if it were UTC, in ms. */
const wallMs = (day: string, minute: number) => Date.parse(`${day}T00:00:00Z`) + minute * MINUTE_MS;

/** How far the business's wall clock is ahead of UTC at `at`, in ms. */
function offsetAt(at: number, timeZone: string): number {
  const clock = businessClock(new Date(at), timeZone);
  return wallMs(clock.day, clock.minute) - Math.floor(at / MINUTE_MS) * MINUTE_MS;
}

/**
 * `minute` after midnight of `day` (`yyyy-mm-dd`) in `timeZone`, as a UTC time. Daylight saving:
 * a time that does not exist (spring forward) moves forward by the gap; a time that happens twice
 * (fall back) takes the first one.
 */
export function businessTimeToUtc(day: string, minute: number, timeZone: string): Date {
  const wall = wallMs(day, minute);
  // The offset half a day before and after covers both sides of any change on that day.
  const before = offsetAt(wall - HALF_DAY_MS, timeZone);
  const after = offsetAt(wall + HALF_DAY_MS, timeZone);
  const fits = [wall - before, wall - after]
    .filter((at) => offsetAt(at, timeZone) + at === wall)
    .sort((a, b) => a - b);
  // None fits: the time falls in a spring-forward gap; the offset before it moves it forward.
  return new Date(fits[0] ?? wall - before);
}
