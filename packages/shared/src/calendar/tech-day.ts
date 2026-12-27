// One day of the team at a glance: a line per tech with a bar per job, so a free hour is seen while the
// customer is still on the phone. Places and hours only; each app draws it.
// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs
import type { Calendar, CalendarJob } from "../contract/jobs";
import { firstNameOf } from "../first-name";
import { lanes, nowLine, placeBlock, weekDays } from "./calendar";

/** 8 AM to 6 PM, wider when a job or the time now is outside. */
const FIRST_HOUR = 8;
const LAST_HOUR = 18;
/** With more, their words would touch. */
const MOST_HOUR_WORDS = 6;

export interface DayBar {
  id: string;
  look: "needs_tech" | "active" | "open" | "done";
  /** Percent of the hours shown. */
  start: number;
  width: number;
  /** Jobs at the same time share the line's height. */
  lane: number;
  of: number;
}

export interface TechLine {
  /** Null: the jobs that need a tech. */
  techId: string | null;
  jobs: number;
  bars: DayBar[];
}

export interface TechDay {
  hours: { hour: number; at: number }[];
  /** Null on another day than today. */
  now: number | null;
  /** What needs a tech first, then each tech. */
  lines: TechLine[];
}

const LOOKS = {
  new: "needs_tech",
  offered: "needs_tech",
  accepted: "open",
  on_the_way: "active",
  arrived: "active",
  done: "done",
} as const;

function hoursOf(minutes: readonly number[]): { from: number; to: number } {
  return {
    from: Math.max(0, Math.min(FIRST_HOUR, ...minutes.map((minute) => Math.floor(minute / 60)))),
    to: Math.min(24, Math.max(LAST_HOUR, ...minutes.map((minute) => Math.ceil(minute / 60)))),
  };
}

function hourWords(from: number, to: number): number[] {
  const step = [2, 3, 4].find((one) => (to - from) / one <= MOST_HOUR_WORDS) ?? 6;
  const first = Math.ceil(from / step) * step;
  // The last hour is the edge: no room for its words.
  return Array.from({ length: 24 / step }, (_, index) => first + index * step).filter(
    (hour) => hour < to,
  );
}

/** Null when there is nothing to compare: no job that takes time that day, or only one person and no open job. */
export function techDay(calendar: Calendar, day: string, now: Date): TechDay | null {
  const { techs, timeZone } = calendar;
  const all = weekDays(calendar).find((one) => one.day === day)?.jobs ?? [];
  // A canceled job takes nobody's time.
  const jobs = all.filter(
    (job): job is CalendarJob & { status: keyof typeof LOOKS } => job.status !== "canceled",
  );
  const hasOpen = jobs.some((job) => job.techId === null);
  if (jobs.length === 0 || techs.length + Number(hasOpen) < 2) return null;

  const minute = nowLine(now, day, timeZone);
  const places = jobs.map((job) => placeBlock(job, day, timeZone));
  const { from, to } = hoursOf([
    ...places.flatMap(({ startMinute, minutes }) => [startMinute, startMinute + minutes]),
    ...(minute === null ? [] : [minute]),
  ]);
  const total = (to - from) * 60;
  const percent = (at: number) => Math.min(100, Math.max(0, ((at - from * 60) / total) * 100));

  const lineOf = (techId: string | null): TechLine => {
    const own = jobs.filter((job) => job.techId === techId);
    const placed = lanes(own, day, timeZone);
    return {
      techId,
      jobs: own.length,
      bars: own.map((job) => {
        const { startMinute, minutes } = placeBlock(job, day, timeZone);
        const start = percent(startMinute);
        return {
          id: job.id,
          look: LOOKS[job.status],
          start,
          width: percent(startMinute + minutes) - start,
          ...(placed.get(job.id) ?? { lane: 0, of: 1 }),
        };
      }),
    };
  };
  return {
    hours: hourWords(from, to).map((hour) => ({ hour, at: percent(hour * 60) })),
    now: minute === null ? null : percent(minute),
    lines: [...(hasOpen ? [lineOf(null)] : []), ...techs.map((tech) => lineOf(tech.id))],
  };
}

/** "Mike", "Mike R." when two share a first name, the whole name when that is the same too; "" for an erased person. */
export function shortNames(people: readonly { id: string; name: string }[]): Map<string, string> {
  const firsts = people.map(({ name }) => firstNameOf(name));
  const short = people.map(({ name }, index) => {
    const first = firsts[index] ?? "";
    const last = name.trim().split(/\s+/).at(-1) ?? "";
    const isShared = firsts.filter((one) => one === first).length > 1;
    const letter = Array.from(last)[0];
    return isShared && last !== first && letter ? `${first} ${letter}.` : first;
  });
  return new Map(
    people.map(({ id, name }, index) => {
      const own = short[index] ?? "";
      const isAlone = short.filter((one) => one === own).length === 1;
      return [id, isAlone ? own : name.trim()];
    }),
  );
}

/** The first whole hour from `hour` when none of these jobs is on; null when the day has none left. */
export function freeHourFrom(
  hour: number,
  jobs: readonly CalendarJob[],
  day: string,
  timeZone: string,
): number | null {
  const busy = jobs
    .filter(({ status }) => status !== "done" && status !== "canceled")
    .map((job) => placeBlock(job, day, timeZone));
  for (let at = hour; at < 24; at += 1) {
    const isFree = busy.every(
      ({ startMinute, minutes }) =>
        startMinute >= (at + 1) * 60 || startMinute + minutes <= at * 60,
    );
    if (isFree) return at;
  }
  return null;
}
