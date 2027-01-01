// A tech's day in the new look, in words (B900, design/v4/servlex-look/5-offers.webp and 9-tech.webp): the blue
// card, the three numbers, and each job once under its day. ../tech-today.ts reads the same day for the look before.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import {
  addDays,
  businessClock,
  callUrl,
  type JobStatus,
  type OwnJobPay,
  type StepColor,
  shortAddress,
  statusWord,
} from "@jovi/shared";
import type { DayCardProps, DayNumber, JobRowProps } from "@jovi/ui";
import type { Href } from "expo-router";
import { t } from "../../i18n";
import type { NowJob } from "../do-now";
import { seesAll } from "../job-routes";
import { type JobMove, nextStep, stepWords, type WaitingJobs } from "../job-steps";
import { commas, dayAhead, moneyText, spanWords, timeText } from "../job-words";
import { jobRoute } from "./routes";
import { type DayInput, type DayJob, dayJobs, isMoving, nowOf } from "./tech-today";

const MINUTE_MS = 60_000;
/** As the API counts a job late (`jobs.late_since`). */
const LATE_AFTER_MINUTES = 15;
/** A first job this near is no longer "good morning". */
const NEAR_MINUTES = 60;
const NOON = 12 * 60;

/** What a press does: a page, a call, the map, or the question of Do it now. */
export type TechPress =
  | { href: Href }
  | { url: string }
  | { directionsTo: string }
  | { startNow: NowJob }
  | { move: JobMove };

type Swipe = Pick<NonNullable<JobRowProps["swipe"]>[number], "id" | "label" | "icon"> & {
  press: TechPress;
};

export interface TechRow extends Pick<JobRowProps, "title" | "line" | "end"> {
  id: string;
  press: TechPress | null;
  swipe: Swipe[];
  /** The one next step, on a swipe the other way. */
  forward?: (Swipe & { color: StepColor }) | null;
}

export interface TechGroup {
  id: string;
  title: string;
  color?: StepColor;
  end?: string;
  rows: TechRow[];
}

type Card = Pick<DayCardProps, "title" | "line"> & {
  action?: { label: string; spoken: string; press: TechPress };
};

/** What they closed today. Undefined while it is read, null when it is not known. */
interface Earned {
  earningsCents: number;
  jobs: (Pick<OwnJobPay, "jobId" | "jobTypeName" | "closedAt" | "earningsCents"> & {
    timeZone: string;
  })[];
}

interface Me {
  earned: Earned | null | undefined;
  /** Their first name. */
  name: string | null;
  /** Jobs with a step still on this phone. */
  waiting?: WaitingJobs;
}

const customerOf = ({ id }: DayJob, { works }: DayInput) => works.get(id)?.customer;
/** On the card the street is enough: its row and its page have the town. */
const streetOf = ({ address }: Pick<DayJob, "address">) => address.split(",")[0] ?? address;
const hrefOf = ({ businessId, id }: DayJob) => jobRoute(businessId, id);

function openAction(job: DayJob, input: DayInput): Pick<Card, "action"> {
  const label = t("day.open");
  const name = customerOf(job, input)?.name ?? job.jobType.name;
  return { action: { label, spoken: `${label} ${name}`, press: { href: hrefOf(job) } } };
}

function movingCard(job: DayJob, input: DayInput): Card {
  const name = customerOf(job, input)?.name;
  const place = streetOf(job);
  const title =
    job.status === "on_the_way"
      ? t("day.ownOnTheWay", { place: name ?? place })
      : name
        ? t("day.ownAtName", { name })
        : t("day.ownAt", { place });
  return { title, line: commas([job.jobType.name, place]), ...openAction(job, input) };
}

/** The next job of today, not on the way yet. */
function nextCard(job: DayJob, today: DayJob[], input: DayInput, { earned, name }: Me): Card {
  const { now } = input;
  const minutesLeft = (Date.parse(job.start) - now.getTime()) / MINUTE_MS;
  const time = timeText(job.start, job.timeZone);
  const open = openAction(job, input);
  const isMorning = businessClock(now, job.timeZone).minute < NOON;
  if (isMorning && minutesLeft > NEAR_MINUTES && earned?.jobs.length === 0) {
    return {
      title: name ? t("day.morningName", { name }) : t("day.morning"),
      line: t("techDay.morning", { count: today.length, time }),
      ...open,
    };
  }
  const line = commas([customerOf(job, input)?.name ?? job.jobType.name, streetOf(job)]);
  if (job.scheduledAt === null) return { title: t("day.ownNow"), line, ...open };
  if (minutesLeft <= -LATE_AFTER_MINUTES) {
    const late = spanWords(Math.floor(-minutesLeft));
    return { title: t("day.lateYou", { time: late }), line: commas([time, line]), ...open };
  }
  return { title: t("day.ownNext", { when: t("day.when.today", { time }) }), line, ...open };
}

/** Nothing left to do. Null while nobody knows if something was done. */
function restCard({ earned }: Me): Card | null {
  if (earned === undefined) return null;
  if (earned === null) return { title: t("day.calm") };
  const count = earned.jobs.length;
  if (count === 0) return { title: t("day.none"), line: t("day.quietMore") };
  const amount = moneyText(earned.earningsCents);
  return { title: t("day.quiet"), line: t("techDay.allDone", { count, amount }) };
}

/** The last job they closed with no connection, while it waits on this phone. */
function savedCloseCard({ saved, schedule, earlier, works }: DayInput): Card | null {
  const close = saved.findLast(({ kind, notSent }) => kind === "close" && !notSent);
  const job = [...(earlier ?? []), ...schedule.jobs].find(({ id }) => id === close?.jobId);
  if (!job) return null;
  const name = works.get(job.id)?.customer?.name;
  return {
    title: name
      ? t("techDay.closed", { name })
      : t("techDay.closedPlace", { place: streetOf(job) }),
    line: t("techDay.closedLine"),
  };
}

/** The small card of a day with nothing left: what comes next. */
export function quietTech(
  { tomorrow, done }: { tomorrow: DayJob | undefined; done: number },
  isTaking: boolean,
): { title: string; line: string } {
  if (tomorrow) {
    const place = streetOf(tomorrow);
    return {
      title: t("techDay.tomorrowAt", { time: timeText(tomorrow.start, tomorrow.timeZone) }),
      line: isTaking ? t("techDay.tomorrowLine", { place }) : place,
    };
  }
  if (!isTaking) return { title: t("day.tech.off"), line: t("techDay.offLine") };
  return done > 0
    ? { title: t("day.quietMore"), line: t("day.quietLine") }
    : { title: t("nothingToday.title"), line: t("techDay.quietLine") };
}

const STEP: Partial<Record<JobStatus, StepColor>> = {
  accepted: "accepted",
  on_the_way: "onTheWay",
  arrived: "arrived",
};

/** Today the next step; a job of a later day can only be done now instead. */
function forwardOf(job: DayJob, input: DayInput, { waiting }: Me): TechRow["forward"] {
  const { id: jobId, businessId, address, day, status, today } = job;
  if (waiting?.has(jobId)) return null;
  if (day > today) {
    const press = startNow(job, input);
    return (
      press && { id: "now", label: t("doNow.button"), icon: "clock", color: "accepted", press }
    );
  }
  const step = nextStep(status);
  if (step?.to !== "on_the_way") return null;
  const press = { move: { businessId, jobId, to: step.to, address } };
  return { id: "step", label: stepWords(step), icon: "directions", color: "onTheWay", press };
}

function startNow(job: DayJob, input: DayInput): { startNow: NowJob } | null {
  if (Date.parse(job.start) <= input.now.getTime()) return null;
  const name = customerOf(job, input)?.name ?? job.jobType.name;
  const now = nowOf(job, name, input.businesses);
  return now && { startNow: now };
}

function swipeOf(job: DayJob, input: DayInput, { waiting }: Me): Swipe[] {
  const phone = customerOf(job, input)?.phone;
  // On a later day it is the swipe the other way (forwardOf).
  const now = job.day > job.today || waiting?.has(job.id) ? null : startNow(job, input);
  return [
    ...(phone
      ? [
          {
            id: "call",
            label: t("day.callCustomer"),
            icon: "phone",
            press: { url: callUrl(phone) },
          } as const,
        ]
      : []),
    {
      id: "directions",
      label: t("techDay.directions"),
      icon: "directions",
      press: { directionsTo: job.address },
    },
    ...(now ? [{ id: "now", label: t("doNow.button"), icon: "clock", press: now } as const] : []),
  ];
}

function rowOf(job: DayJob, input: DayInput, me: Me): TechRow {
  const { id, address, jobType, start, scheduledAt, status, timeZone, day, today } = job;
  const time = scheduledAt === null ? t("techJob.now") : timeText(start, timeZone);
  const color = STEP[status];
  return {
    id,
    title: shortAddress(address),
    line: commas([jobType.name, customerOf(job, input)?.name ?? null]),
    end:
      day > today
        ? { top: time, ...(day > addDays(today, 1) && { under: dayAhead(day, today) }) }
        : {
            top: time,
            under: t(`status.${statusWord(status)}`),
            ...(color && { underColor: color }),
          },
    press: { href: hrefOf(job) },
    swipe: swipeOf(job, input, me),
    forward: forwardOf(job, input, me),
  };
}

const doneRow = ({
  jobId,
  jobTypeName,
  closedAt,
  earningsCents,
  timeZone,
}: Earned["jobs"][number]) => ({
  id: jobId,
  title: jobTypeName,
  line: timeText(closedAt, timeZone),
  end: { top: moneyText(earningsCents) },
  press: null,
  swipe: [],
});

/** The end of their last job today, when that is still to come. */
function freeFrom(today: DayJob[], now: Date): DayNumber[] {
  const ends = today.map(({ start, minutes, timeZone }) => ({
    at: Date.parse(start) + minutes * MINUTE_MS,
    timeZone,
  }));
  const last = ends.sort((a, b) => b.at - a.at)[0];
  if (!last || last.at <= now.getTime()) return [];
  const value = timeText(new Date(last.at).toISOString(), last.timeZone);
  return [{ label: t("techDay.freeFrom"), value }];
}

/** With nothing left the blue card says it all. */
function numbersOf(today: DayJob[], isQuiet: boolean, { earned }: Me, now: Date): DayNumber[] {
  if (isQuiet) return [];
  const free = freeFrom(today, now);
  if (!earned) return free;
  const done = earned.jobs.length;
  if (done + today.length === 0) return [];
  return [
    {
      label: t("techDay.jobsDone"),
      value: t("techDay.doneOf", { done, count: done + today.length }),
    },
    { label: t("techDay.made"), value: moneyText(earned.earningsCents) },
    ...free,
  ];
}

export function techDay(input: DayInput, me: Me) {
  const { works, businesses, earlier, now } = input;
  const jobs = dayJobs(input).filter(
    (job) =>
      works.get(job.id) !== null &&
      // A business with a board lists its jobs there.
      !seesAll(businesses[job.businessId] ?? []),
  );
  const current = jobs.findLast(isMoving);
  // One under way since yesterday is work of today.
  const today = jobs.filter((job) => isMoving(job) || job.day === job.today);
  const next = today.find((job) => job !== current);
  const leftOpen = jobs.filter((job) => !isMoving(job) && job.day < job.today);
  const [old] = leftOpen;
  const isQuiet = earlier !== undefined && today.length + leftOpen.length === 0;
  const { earned } = me;
  const done = earned?.jobs.length ?? 0;
  const all = done + today.length;
  const isTomorrow = (job: DayJob) => job.day === addDays(job.today, 1);
  const ahead = jobs.filter((job) => job.day > job.today && !isMoving(job));
  const rows = (some: DayJob[]) => some.map((job) => rowOf(job, input, me));
  const groups: TechGroup[] = [
    {
      id: "later",
      title: t("techDay.later"),
      color: "accepted",
      rows: rows(today.filter((job) => job !== current)),
    },
    {
      id: "done",
      title: t("techDay.done"),
      color: "done",
      // When nothing is left, the blue card says what it is.
      ...(earned && {
        end: isQuiet
          ? moneyText(earned.earningsCents)
          : t("techDay.madeLine", { amount: moneyText(earned.earningsCents) }),
      }),
      rows: (earned?.jobs ?? []).map(doneRow),
    },
    {
      id: "tomorrow",
      title: t("day.tomorrow"),
      color: "accepted",
      rows: rows(ahead.filter(isTomorrow)),
    },
    {
      id: "ahead",
      title: t("day.comingUp"),
      color: "accepted",
      rows: rows(ahead.filter((job) => !isTomorrow(job))),
    },
  ];
  const card: Card | null = current
    ? movingCard(current, input)
    : next
      ? nextCard(next, today, input, me)
      : old
        ? { title: t("board.notClosed", { count: leftOpen.length }), ...openAction(old, input) }
        : (savedCloseCard(input) ?? restCard(me));
  return {
    card,
    progress: { done, all, label: t("day.progress", { done, count: all }) },
    numbers: numbersOf(today, isQuiet, me, now),
    groups: groups.filter((group) => group.rows.length > 0),
    isQuiet,
    /** For `quietTech`. */
    rest: { tomorrow: ahead.find(isTomorrow), done },
  };
}

export type TechDay = ReturnType<typeof techDay>;
