// Jobs at the same time share one column (B954, design/v4/servlex-look, pictures 38 and 43): the done ones are one
// light line, and where there is no room side by side, the others are one block too.
import { lanesOf } from "@jovi/shared";
import { type CalendarBlock, calendarBlockMinutes } from "./CalendarBlock";

/** Side by side, a shorter name than this says nothing. */
export const LEAST_LANE = 88;
/** As high as its one line. */
const DONE_MINUTES = 24;

export type PlacedBlock = CalendarBlock & { lane: { lane: number; of: number } };
export type CalendarGroup = {
  id: string;
  kind: "done" | "open";
  startMinute: number;
  minutes: number;
  /** Soonest first. */
  jobs: readonly CalendarBlock[];
  lane: { lane: number; of: number };
};
export type CalendarPart = PlacedBlock | CalendarGroup;

export const isGroup = (part: CalendarPart): part is CalendarGroup => "jobs" in part;

const isDone = ({ step }: CalendarBlock) => step?.isOver === true && step.color === "done";
const lengthOf = (one: CalendarBlock | Omit<CalendarGroup, "lane">) =>
  "jobs" in one ? one.minutes : calendarBlockMinutes(one);

type Loose = CalendarBlock | Omit<CalendarGroup, "lane">;

/** Jobs that touch each other, soonest first. */
function clustersOf<T extends Loose>(parts: readonly T[]): T[][] {
  const clusters: T[][] = [];
  let end = -Infinity;
  for (const part of [...parts].sort((a, b) => a.startMinute - b.startMinute)) {
    const last = clusters.at(-1);
    if (last && part.startMinute < end) last.push(part);
    else clusters.push([part]);
    // A new one starts after `end`, so its own end is the later one.
    end = Math.max(end, part.startMinute + lengthOf(part));
  }
  return clusters;
}

function groupOf(jobs: readonly CalendarBlock[], kind: CalendarGroup["kind"]) {
  const startMinute = Math.min(...jobs.map((one) => one.startMinute));
  const end = Math.max(...jobs.map((one) => one.startMinute + calendarBlockMinutes(one)));
  const first = jobs[0]?.id ?? "";
  const minutes = kind === "done" ? DONE_MINUTES : end - startMinute;
  return { id: `${kind}-${first}`, kind, startMinute, minutes, jobs };
}

const closeDone = (cluster: CalendarBlock[]): Loose[] => {
  const done = cluster.filter(isDone);
  return done.length < 2
    ? cluster
    : [groupOf(done, "done"), ...cluster.filter((one) => !isDone(one))];
};

const withLanes = (parts: readonly Loose[]): CalendarPart[] => {
  const lanes = lanesOf(
    parts.map((one) => ({ id: one.id, startMinute: one.startMinute, minutes: lengthOf(one) })),
  );
  return parts.map((one) => ({ ...one, lane: lanes.get(one.id) ?? { lane: 0, of: 1 } }));
};

/** What a column draws. `width` is the column's, in px; 0 while it is not known. */
export function calendarParts(blocks: readonly CalendarBlock[], width: number): CalendarPart[] {
  const placed = withLanes(clustersOf(blocks).flatMap(closeDone));
  const isTight = ({ lane }: CalendarPart) => width > 0 && width / lane.of < LEAST_LANE;
  if (!placed.some(isTight)) return placed;
  return withLanes(
    clustersOf(placed).flatMap((cluster): Loose[] => {
      const jobs = cluster.filter((one): one is PlacedBlock => !isGroup(one));
      if (jobs.length < 2 || !cluster.some(isTight)) return cluster;
      return [...cluster.filter(isGroup), groupOf(jobs, "open")];
    }),
  );
}
