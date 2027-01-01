// When a person is free on one day: the first time a job of some length fits, and the free hours between jobs.
// Display only: the API says who is busy. Spec: agent-os/specs/2026-12-28-1400-servlex-look (B908)
import type { CalendarJob } from "../contract/jobs";
import { MINUTES_PER_DAY, nowLine, placeBlock } from "./calendar";

/** Free times are said on the quarter hour. */
const STEP = 15;
const MINUTE_MS = 60_000;
/** Less is no time to start a job. */
const LEAST_SPAN = 30;

export interface Span {
  /** From the day's midnight. */
  startMinute: number;
  minutes: number;
}

export interface PersonDay {
  /** The jobs of one person. */
  jobs: readonly CalendarJob[];
  day: string;
  timeZone: string;
  now: Date;
}

const nextStep = (minute: number) => Math.ceil(minute / STEP) * STEP;

/** What still takes their time, soonest first. */
function busyOf({ jobs, day, timeZone, now }: PersonDay): { start: number; end: number }[] {
  const minute = nowLine(now, day, timeZone);
  return jobs
    .filter(({ status }) => status !== "done" && status !== "canceled")
    .map((job) => {
      const { startMinute, minutes } = placeBlock(job, day, timeZone);
      const isOnIt = job.status === "arrived" || job.status === "on_the_way";
      // It takes longer than planned: they are not free while they are still there.
      const least = isOnIt && minute !== null ? minute + 1 : 0;
      // A job that began at 10:45:40 ends in the minute after: at 11:15 sharp they are still busy.
      const rest = Date.parse(job.start) % MINUTE_MS === 0 ? 0 : 1;
      return { start: startMinute, end: Math.max(startMinute + minutes + rest, least) };
    })
    .sort((a, b) => a.start - b.start);
}

/** The first minute from `from` that `minutes` fit between their jobs; null when the day has none left. A late one may end after midnight. */
export function firstFreeMinute(person: PersonDay, from: number, minutes: number): number | null {
  let at = from;
  for (const { start, end } of busyOf(person)) {
    if (start < at + minutes && end > at) at = nextStep(end);
  }
  return at < MINUTES_PER_DAY ? at : null;
}

/** Their free hours between `from` and `to`, none that has passed. */
export function freeSpans(person: PersonDay, from: number, to: number): Span[] {
  const minute = nowLine(person.now, person.day, person.timeZone);
  let at = Math.max(from, minute === null ? from : nextStep(minute + 1));
  const spans: Span[] = [];
  const add = (end: number) => {
    if (end - at >= LEAST_SPAN) spans.push({ startMinute: at, minutes: end - at });
  };
  for (const { start, end } of busyOf(person)) {
    add(Math.min(start, to));
    at = Math.max(at, nextStep(end));
  }
  add(to);
  return spans;
}

/** When they can go today: now, from a minute on, or not any more. */
export function freeToday(person: PersonDay): { isNow: boolean; minute: number } | null {
  const now = nowLine(person.now, person.day, person.timeZone);
  if (now === null) return null;
  const minute = firstFreeMinute(person, now, LEAST_SPAN);
  return minute === null ? null : { isNow: minute === now, minute };
}
