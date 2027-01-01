// The 24 hours of a day with who is free at each one (B957, design/v4/servlex-look picture 09). Display only: the
// API decides who is busy when the time is saved.
import { businessTimeToUtc, shortNames } from "./calendar";
import { activeJobStatuses, type Calendar } from "./contract/jobs";
import type { TimeOff } from "./contract/team";
import { offOn } from "./time-off";

const MINUTE = 60_000;
const isActive = (status: string) => (activeJobStatuses as readonly string[]).includes(status);

export interface FreeHour {
  /** UTC. */
  at: string;
  /** Who can go then, by first name; undefined while the day is not read. */
  free: string[] | undefined;
  isEveryone: boolean;
}

export interface DayPart {
  id: "morning" | "afternoon" | "evening";
  hours: FreeHour[];
}

const PARTS = [
  { id: "morning", from: 0, to: 12 },
  { id: "afternoon", from: 12, to: 18 },
  { id: "evening", from: 18, to: 24 },
] as const;

/** When it is today, from the next hour on: a time that has passed is refused. A part with no hours left is not there. */
export function freeHours(
  /** The day's own; undefined while it is read. */
  calendar: Calendar | undefined,
  {
    day,
    timeZone,
    minutes,
    jobId,
    now,
    timeOff = [],
  }: {
    day: string;
    timeZone: string;
    minutes: number;
    jobId: string;
    now: Date;
    timeOff?: readonly TimeOff[] | undefined;
  },
): DayPart[] {
  const names = shortNames(calendar?.techs ?? []);
  // The moved job is not in its own way.
  const taken = (calendar?.jobs ?? []).filter((job) => job.id !== jobId && isActive(job.status));
  const isFree = (techId: string, from: number) =>
    !offOn(timeOff, techId, day) &&
    !taken.some((job) => {
      const start = Date.parse(job.start);
      return (
        job.techId === techId &&
        start < from + minutes * MINUTE &&
        start + job.minutes * MINUTE > from
      );
    });
  const hourAt = (hour: number): FreeHour => {
    const at = businessTimeToUtc(day, hour * 60, timeZone);
    const free = calendar?.techs.filter(({ id }) => isFree(id, at.getTime()));
    return {
      at: at.toISOString(),
      free: free?.map(({ id, name }) => names.get(id) || name),
      isEveryone: free !== undefined && free.length > 1 && free.length === calendar?.techs.length,
    };
  };
  return PARTS.map(({ id, from, to }) => ({
    id,
    hours: Array.from({ length: to - from }, (_, index) => hourAt(from + index)).filter(
      ({ at }) => Date.parse(at) > now.getTime(),
    ),
  })).filter(({ hours }) => hours.length > 0);
}
