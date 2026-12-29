// The owner's day in the new look, for both apps: which job stands at which step and the one thing that
// matters most now. The apps only word it. Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the owner)

import { businessClock } from "./calendar/calendar";
import type { Board, BoardJob, TodayItem } from "./contract/jobs";
import { JOB_STEPS, type JobStep, jobStep } from "./job-steps";
import { lateNote } from "./status-words";

type LateItem = Extract<TodayItem, { reason: "late" }>;
export type DayStep = Exclude<JobStep, "late">;

export interface DayJob {
  job: BoardJob;
  step: DayStep;
  /** The person who reads it does it themselves. */
  isMine: boolean;
  /** Only a job that is late now. `phone`: its tech's, null when there is none to call. */
  late: { since: string; phone: string | null } | null;
}

/** The one thing the blue card says. */
export type DayNow =
  | { kind: "late"; job: DayJob }
  | { kind: "morning"; jobs: number; needTech: DayJob[] }
  | { kind: "needsTech"; jobs: DayJob[] }
  | { kind: "own"; job: DayJob }
  | { kind: "notClosed"; jobs: number; sinceDay: string }
  | { kind: "next"; job: DayJob }
  | { kind: "underWay"; jobs: number }
  | { kind: "allDone"; jobs: number }
  | { kind: "noJobs" };

export interface OwnerDay {
  /** Each open job and each done one, once, under its step; done last. A step with no job is left out. */
  steps: { step: DayStep; jobs: DayJob[] }[];
  now: DayNow;
  /** How far the day is, for the logo. */
  progress: { done: number; all: number };
  /** Nothing is left to do today: only then the mascot shows. */
  isQuiet: boolean;
  /** No one but the reader takes jobs here, so no page speaks of techs. */
  worksAlone: boolean;
}

/** When it starts, or since when it waits. */
export const jobMoment = ({
  scheduledAt,
  since,
}: Pick<BoardJob, "scheduledAt" | "since">): number => Date.parse(scheduledAt ?? since);

/** With no time set the board does not say its day, so it counts as from before. */
const isFromBefore = ({ scheduledAt }: BoardJob, { day, timeZone }: Board): boolean =>
  scheduledAt === null || businessClock(new Date(scheduledAt), timeZone).day < day;

/**
 * Every open job that stands at a step of the day, once. Jobs of earlier days that were not closed are
 * one row under Needs you, "2 jobs not closed".
 */
export function openJobsOf(board: Board): BoardJob[] {
  const { needsYou, techs, openNow, today } = board;
  const notClosed = needsYou.find((item) => item.reason === "not_closed");
  const held = needsYou.flatMap((item) =>
    item.reason === "late" || item.reason === "no_tech" ? [item.job] : [],
  );
  const own = new Set(held.map(({ id }) => id));
  // With no time set the job may be of today: twice is better than nowhere.
  const isNotClosed = (job: BoardJob) =>
    notClosed !== undefined &&
    !own.has(job.id) &&
    (job.status === "on_the_way" || job.status === "arrived") &&
    job.scheduledAt !== null &&
    isFromBefore(job, board);
  const onNow = techs.flatMap(({ now }) => (now ? [now.job] : []));
  const jobs = new Map([...onNow, ...today, ...openNow, ...held].map((job) => [job.id, job]));
  if (notClosed) jobs.delete(notClosed.job.id);
  return [...jobs.values()].filter((job) => !isNotClosed(job));
}

const STARTED: readonly DayStep[] = ["on_the_way", "arrived", "done"];
/** Hours of the business's clock when the card says good morning. */
const MORNING = { from: 5, to: 12 };

export function ownerDay(board: Board, { now, me }: { now: Date; me: string }): OwnerDay {
  const lateItems = new Map(
    board.needsYou
      .filter((item): item is LateItem => item.reason === "late")
      .map((item) => [item.job.id, item]),
  );
  const lateOf = (job: BoardJob): DayJob["late"] => {
    const item = lateItems.get(job.id);
    if (!item) return null;
    const { lateSince, techPhone } = item;
    // With no set time there is no start to wait for.
    const start = job.scheduledAt ?? lateSince;
    const note = lateNote({ status: job.status, start, lateSince }, now);
    return note?.kind === "late" ? { since: note.since, phone: techPhone } : null;
  };
  const dayJob = (job: BoardJob): DayJob[] => {
    const step = jobStep(job);
    if (step === null || step === "late") return [];
    return [{ job, step, isMine: job.techId === me, late: step === "done" ? null : lateOf(job) }];
  };
  const open = openJobsOf(board)
    .flatMap(dayJob)
    .sort((a, b) => jobMoment(a.job) - jobMoment(b.job));
  const done = board.closed.flatMap(dayJob);
  const jobs = [...open, ...done];
  const steps = JOB_STEPS.flatMap((step) => {
    const standing = jobs.filter((one) => one.step === step);
    return step === "late" || standing.length === 0 ? [] : [{ step, jobs: standing }];
  });
  const notClosed = board.needsYou.find((item) => item.reason === "not_closed");
  const { totals } = board;
  return {
    steps,
    now: whatMatters({ open, done, notClosed, now, board }),
    progress: { done: totals.done, all: totals.jobs },
    isQuiet: open.length === 0 && notClosed === undefined,
    worksAlone: board.techs.every(({ id }) => id === me),
  };
}

function whatMatters({
  open,
  done,
  notClosed,
  now,
  board,
}: {
  open: DayJob[];
  done: DayJob[];
  notClosed: TodayItem | undefined;
  now: Date;
  board: Board;
}): DayNow {
  const at = (step: DayStep) => open.filter((one) => one.step === step);
  const late = open
    .filter((one) => one.late !== null)
    .sort((a, b) => Date.parse(a.late?.since ?? "") - Date.parse(b.late?.since ?? ""))[0];
  if (late) return { kind: "late", job: late };

  const needTech = at("needs_tech");
  const hour = Math.floor(businessClock(now, board.timeZone).minute / 60);
  const hasStarted = done.length > 0 || open.some(({ step }) => STARTED.includes(step));
  if (open.length > 0 && !hasStarted && hour >= MORNING.from && hour < MORNING.to) {
    return { kind: "morning", jobs: open.length, needTech };
  }

  const underWay = [...at("arrived"), ...at("on_the_way")];
  // Their own job, when it comes before the first one that needs a tech (design/v4/servlex-look/3-owner-does-jobs).
  const own = [...underWay, ...at("accepted")].find(({ isMine }) => isMine);
  const [first] = needTech;
  if (own && (!first || jobMoment(own.job) <= jobMoment(first.job)))
    return { kind: "own", job: own };
  if (first) return { kind: "needsTech", jobs: needTech };
  if (notClosed?.reason === "not_closed") {
    return { kind: "notClosed", jobs: notClosed.jobs, sinceDay: notClosed.sinceDay };
  }
  const next = open.find(({ step }) => step === "accepted" || step === "offered");
  if (next) return { kind: "next", job: next };
  if (underWay.length > 0) return { kind: "underWay", jobs: underWay.length };
  const { jobs } = board.totals;
  return done.length > 0 || jobs > 0
    ? { kind: "allDone", jobs: Math.max(jobs, done.length) }
    : { kind: "noJobs" };
}
