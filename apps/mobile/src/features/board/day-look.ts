// The owner's day in the new look, in words (B899, design/v4/servlex-look/4-day-that-feels-alive.webp): the
// blue card, the four counts, the day's money, and the jobs by step. What matters most and where a job
// stands is `ownerDay` of @jovi/shared. Spec: agent-os/specs/2026-12-28-1400-servlex-look
import {
  activeJobStatuses,
  addDays,
  type Board,
  type BoardJob,
  businessClock,
  callUrl,
  type DayJob,
  type DayStep,
  DEFAULT_LOCALE,
  firstNameOf,
  formatDay,
  type OwnerDay,
  ownerDay,
  STEP_LOOK,
  type StepColor,
  shortAddress,
  stepTextKey,
} from "@jovi/shared";
import type { DayCardProps, JobRowProps, StepTile } from "@jovi/ui";
import type { Href } from "expo-router";
import { personName, t } from "../../i18n";
import { type NowJob, nowJob } from "../do-now";
import { jobRowRoute } from "../job-routes";
import { type JobMove, nextStep, stepWords } from "../job-steps";
import { commas, dayText, moneyText, spanText, timeText } from "../job-words";
import { changeTechRoute, whoTakesItRoute } from "../who-takes-it";
import { type BoardView, may, tapJob } from "./view";

/** What a press does: the phone's own app, a page, Job actions, or a call that reads its number first. */
export type DayPress =
  | { url: string }
  | { href: Href }
  | { job: BoardJob }
  | { callCustomerOf: string }
  | DayAct;

/** What Today itself does, not the board: the next step of the person's own job, or Do it now. */
export type DayAct = { move: JobMove } | { startNow: NowJob };

type SwipeWords<Press = DayPress> = Pick<
  NonNullable<JobRowProps["swipe"]>[number],
  "id" | "label" | "icon"
> & {
  press: Press;
};

type ForwardWords<Press = DayPress> = SwipeWords<Press> & { color: StepColor };

export interface DayRow<Press = DayPress>
  extends Pick<JobRowProps, "title" | "mark" | "line" | "end"> {
  id: string;
  action?: { label: string; spoken: string; press: Press } | null;
  press: Press | null;
  swipe: SwipeWords<Press>[];
  /** The one next step, on a swipe the other way. */
  forward?: ForwardWords<Press> | null;
}

export interface DayGroup<Press = DayPress> {
  id: string;
  title: string;
  color?: StepColor;
  end?: string;
  rows: DayRow<Press>[];
}

/** A board, its day, and who reads it. */
export interface DayOfBoard {
  board: Board;
  day: OwnerDay;
  view: BoardView;
}

/** The boards that are read. A late minute counts from the read, so it moves with each one. */
export const daysOf = (
  reads: readonly { board: Board | undefined; businessId: string; readAt: Date }[],
  who: Pick<BoardView, "businesses" | "me" | "waiting">,
): DayOfBoard[] =>
  reads.flatMap(({ board, businessId, readAt: now }) =>
    board
      ? [
          {
            board,
            day: ownerDay(board, { now, me: who.me.userId }),
            view: { ...who, now, businessId },
          },
        ]
      : [],
  );

const nameOf = ({ customerName, jobType }: BoardJob) => customerName ?? jobType.name;
const techOf = ({ techName }: BoardJob) => firstNameOf(techName) || personName(techName);
const spokenFor = (button: string, job: BoardJob) => `${button} ${nameOf(job)}`;

/** "at 2:15 PM", with its day when that is not today; null with no set time. */
function whenWords({ scheduledAt }: BoardJob, { day, timeZone }: Board): string | null {
  if (!scheduledAt) return null;
  const time = timeText(scheduledAt, timeZone);
  return businessClock(new Date(scheduledAt), timeZone).day === day
    ? t("day.when.today", { time })
    : t("day.when.day", { day: dayText(scheduledAt, timeZone), time });
}

const typeAndPlace = ({ customerName, jobType, address }: BoardJob): string | undefined =>
  commas([customerName ? jobType.name : null, address ? shortAddress(address) : null]) || undefined;

/** Jobs a person works on now open their page to work on: On my way, I'm here, Close. */
const isWorkedOn = ({ status, techId }: BoardJob, view: BoardView) =>
  techId === view.me.userId &&
  may(view, "job.update_status") &&
  activeJobStatuses.some((one) => one === status);

/** The page a tap opens; with none, what the person may do with the job; else nothing. */
function openPress(job: BoardJob, view: BoardView): DayPress | null {
  const { businesses, businessId, me } = view;
  if (isWorkedOn(job, view)) return { href: me.jobRoute(businessId, job.id) };
  const href = jobRowRoute(job, businesses[businessId] ?? [], businessId, me);
  if (href) return { href };
  const tapped = tapJob(job, view);
  return tapped && { job: tapped };
}

type Card = Pick<DayCardProps, "title" | "line"> & {
  action?: { label: string; spoken: string; press: DayPress };
};

const openAction = (job: BoardJob, view: BoardView): Pick<Card, "action"> => {
  const press = openPress(job, view);
  const label = t("day.open");
  return press ? { action: { label, spoken: spokenFor(label, job), press } } : {};
};

function assignAction(job: BoardJob, { day, view }: DayOfBoard): Pick<Card, "action"> {
  const href = whoTakesItRoute(job, view.businessId, view.businesses);
  const label = t(day.worksAlone ? "day.take" : "whoTakesIt.assign");
  return href ? { action: { label, spoken: spokenFor(label, job), press: { href } } } : {};
}

function lateCard({ job, isMine, late }: DayJob, { board, view }: DayOfBoard): Card {
  const time = late ? spanText(late.since, view.now) : "";
  const at = job.scheduledAt ? timeText(job.scheduledAt, board.timeZone) : null;
  const words = {
    title: isMine ? t("day.lateYou", { time }) : t("day.late", { name: techOf(job), time }),
    line: commas([nameOf(job), at]),
  };
  if (isMine || !late?.phone) return { ...words, ...openAction(job, view) };
  const label = t("day.call");
  const press = { url: callUrl(late.phone) };
  return { ...words, action: { label, spoken: `${label} ${techOf(job)}`, press } };
}

function needsTechCard(jobs: DayJob[], of: DayOfBoard): Card {
  const { board, day, view } = of;
  const count = jobs.length;
  const title = t(day.worksAlone ? "day.notTaken" : "day.need", { count });
  const job = jobs[0]?.job;
  if (!job) return { title };
  const when = whenWords(job, board);
  const isAhead = job.scheduledAt !== null && Date.parse(job.scheduledAt) > view.now.getTime();
  return {
    title,
    line:
      when && isAhead
        ? t("day.needAt", { count, when })
        : t("day.needWaits", { count, time: spanText(job.scheduledAt ?? job.since, view.now) }),
    ...assignAction(job, of),
  };
}

function ownCard({ job, step }: DayJob, { board, view }: DayOfBoard): Card {
  const street = job.address ? shortAddress(job.address) : null;
  const when = whenWords(job, board);
  const place = street ?? nameOf(job);
  if (step === "accepted") {
    return {
      title: when ? t("day.ownNext", { when }) : t("day.ownNow"),
      line: commas([nameOf(job), street]),
      ...openAction(job, view),
    };
  }
  const title =
    step === "on_the_way"
      ? t("day.ownOnTheWay", { place: nameOf(job) })
      : job.customerName
        ? t("day.ownAtName", { name: job.customerName })
        : t("day.ownAt", { place });
  return { title, line: typeAndPlace(job), ...openAction(job, view) };
}

function morningCard(jobs: number, needTech: DayJob[], of: DayOfBoard, name: string | null): Card {
  const all = t("day.morningJobs", { count: jobs });
  const title = name ? t("day.morningName", { name }) : t("day.morning");
  const [first] = needTech;
  if (!first || of.day.worksAlone) return { title, line: all };
  return {
    title,
    line: t("day.morningNeed", {
      jobs: t("day.jobs", { count: jobs }),
      count: needTech.length,
    }),
    ...assignAction(first.job, of),
  };
}

/** The one thing that matters now. `name`: the person's first name. */
export function dayCard(of: DayOfBoard, name: string | null): Card {
  const { board, day, view } = of;
  const { now } = day;
  switch (now.kind) {
    case "late":
      return lateCard(now.job, of);
    case "morning":
      return morningCard(now.jobs, now.needTech, of, name);
    case "needsTech":
      return needsTechCard(now.jobs, of);
    case "own":
      return ownCard(now.job, of);
    case "notClosed":
      return {
        title: t("board.notClosed", { count: now.jobs }),
        line:
          now.sinceDay === addDays(board.day, -1)
            ? t("board.fromYesterday")
            : t("board.fromDay", { day: formatDay(now.sinceDay, DEFAULT_LOCALE) }),
      };
    case "next": {
      const { job } = now.job;
      const when = whenWords(job, board);
      const words = when
        ? t("day.next", { name: nameOf(job), when })
        : t("day.nextNow", { name: nameOf(job) });
      return { title: t("day.calm"), line: words };
    }
    case "underWay":
      return { title: t("day.calm"), line: t("day.underWay", { count: now.jobs }) };
    case "allDone":
      return {
        title: t("day.allDone", { count: now.jobs }),
        line: t("day.booked", { amount: moneyText(board.totals.bookedCents) }),
      };
    case "noJobs":
      return {
        title: t("day.none"),
        ...(may(view, "job.create") && { line: t("board.nothingBookedBody") }),
      };
  }
}

/** With two businesses there is still one card: the first of these that is true somewhere. */
const RANK: readonly OwnerDay["now"]["kind"][] = [
  "late",
  "needsTech",
  "own",
  "morning",
  "notClosed",
  "next",
  "underWay",
  "allDone",
  "noJobs",
];
export const mostUrgent = (days: readonly DayOfBoard[]): DayOfBoard | undefined =>
  [...days].sort((a, b) => RANK.indexOf(a.day.now.kind) - RANK.indexOf(b.day.now.kind))[0];

/** The logo in the card: how many of the day's jobs, of every business, are done. */
export function dayProgress(days: readonly DayOfBoard[]): DayCardProps["progress"] {
  const sum = (key: "done" | "all") =>
    days.reduce((total, { day }) => total + day.progress[key], 0);
  const [done, all] = [sum("done"), sum("all")];
  return { done, all, label: t("day.progress", { done, count: all }) };
}

const TILES = {
  needsTech: ["needs_tech"],
  underWay: ["on_the_way", "arrived"],
  comingUp: ["offered", "accepted"],
  done: ["done"],
} as const satisfies Record<string, readonly DayStep[]>;
export type TileId = keyof typeof TILES;
const TILE_IDS = Object.keys(TILES) as TileId[];

const TILE_LOOK = {
  needsTech: STEP_LOOK.needs_tech,
  underWay: STEP_LOOK.on_the_way,
  comingUp: STEP_LOOK.accepted,
  done: STEP_LOOK.done,
};

/** The four counts; a business of one has no "Needs a tech" unless a job waits to be taken. */
export function dayTiles({ steps, worksAlone }: OwnerDay, only: TileId | null): StepTile[] {
  return TILE_IDS.flatMap((id) => {
    const isOf: readonly DayStep[] = TILES[id];
    const count = steps
      .filter(({ step }) => isOf.includes(step))
      .reduce((total, { jobs }) => total + jobs.length, 0);
    if (id === "needsTech" && worksAlone && count === 0) return [];
    const label = t(id === "needsTech" && worksAlone ? "day.tile.notTaken" : `day.tile.${id}`);
    const spoken = t("day.tile.spoken", { label, count });
    return [{ id, label, count, spoken, ...TILE_LOOK[id], on: id === only }];
  });
}

/** Booked, paid so far and left for the owner; the last two only for who may see them. */
export function dayMoney({ totals, revenueCents }: Board) {
  const { bookedCents, leftCents, paidCents = revenueCents } = totals;
  return [
    { label: t("day.money.booked"), value: moneyText(bookedCents) },
    ...(paidCents === null ? [] : [{ label: t("day.money.paid"), value: moneyText(paidCents) }]),
    ...(leftCents === null
      ? []
      : [{ label: t("day.money.left"), value: moneyText(leftCents), isTheirs: true }]),
  ];
}

function swipeOf({ job, step, isMine }: DayJob, { board, day, view }: DayOfBoard): SwipeWords[] {
  const { businessId, businesses } = view;
  const phone = isMine ? null : board.techs.find(({ id }) => id === job.techId)?.phone;
  // While a step waits on the phone the API still has the old one: nobody else can take the job over.
  const isWaiting = isMine && view.waiting?.has(job.id);
  const change =
    step === "done" || day.worksAlone || isWaiting
      ? null
      : changeTechRoute(job, businessId, businesses);
  return [
    ...(may(view, "customer.view") && (job.customerName !== null || job.address)
      ? [
          {
            id: "customer",
            label: t("day.callCustomer"),
            icon: "phone" as const,
            press: { callCustomerOf: job.id },
          },
        ]
      : []),
    ...(phone && step !== "done"
      ? [
          {
            id: "tech",
            label: t("day.callTech"),
            icon: "phone" as const,
            press: { url: callUrl(phone) },
          },
        ]
      : []),
    ...(change
      ? [
          {
            id: "change",
            label: t("day.changeTech"),
            icon: "users" as const,
            press: { href: change },
          },
        ]
      : []),
  ];
}

/** The next step of a job the person does themselves; null while a move of it waits, or when it is not theirs to do. */
function ownStep({ job, isMine }: DayJob, { view }: DayOfBoard): ForwardWords | null {
  if (!isMine || view.waiting?.has(job.id)) return null;
  const step = nextStep(job.status);
  if (!step || !may(view, step.to === "close" ? "job.close" : "job.update_status")) return null;
  const { id: jobId, address } = job;
  return {
    id: "step",
    label: stepWords(step),
    ...STEP_SIGN[step.to],
    press: { move: { businessId: view.businessId, jobId, to: step.to, address: address ?? null } },
  };
}

const STEP_SIGN = {
  on_the_way: { icon: "directions", color: "onTheWay" },
  arrived: { icon: "map", color: "arrived" },
  close: { icon: "check", color: "done" },
} as const satisfies Record<JobMove["to"], Pick<ForwardWords, "icon" | "color">>;

/** Only a job that is planned for later can be done now instead. */
function startNow({ job, step }: DayJob, { board, view }: DayOfBoard): ForwardWords | null {
  const { businessId, businesses, me, now } = view;
  const { scheduledAt } = job;
  if (step !== "accepted" || view.waiting?.has(job.id)) return null;
  if (scheduledAt === null || Date.parse(scheduledAt) <= now.getTime()) return null;
  const one = nowJob(
    { ...job, businessId, title: nameOf(job), start: scheduledAt },
    { userId: me.userId, actions: businesses[businessId] ?? [], timeZone: board.timeZone },
  );
  const label = t("doNow.button");
  return one && { id: "now", label, icon: "clock", color: "accepted", press: { startNow: one } };
}

function giveIt({ job }: DayJob, { day, view }: DayOfBoard): ForwardWords | null {
  const href = whoTakesItRoute(job, view.businessId, view.businesses);
  const label = t(day.worksAlone ? "day.take" : "day.giveIt");
  return href && { id: "give", label, icon: "user", color: "needsTech", press: { href } };
}

/** To the right: the one next step of a job of today. */
function forwardOf(one: DayJob, of: DayOfBoard): ForwardWords | null {
  if (one.step === "needs_tech") return giveIt(one, of);
  return one.isMine ? ownStep(one, of) : startNow(one, of);
}

/** "2:15 PM", its day too when that is not today; else since when it waits. */
function timeOf(job: BoardJob, { day, timeZone }: Board): string | null {
  if (!job.scheduledAt) return null;
  const isToday = businessClock(new Date(job.scheduledAt), timeZone).day === day;
  return commas([
    isToday ? null : dayText(job.scheduledAt, timeZone),
    timeText(job.scheduledAt, timeZone),
  ]);
}

function endOf({ job, step, isMine, late }: DayJob, { board, view }: DayOfBoard) {
  if (step === "done") {
    return {
      ...(job.amountCents !== null && { top: moneyText(job.amountCents) }),
      ...(job.techId && !isMine && { under: techOf(job) }),
    };
  }
  const top = timeOf(job, board) ?? undefined;
  const base = top ? { top } : {};
  if (step === "offered") return { ...base, under: t("day.sentTo", { count: job.offeredTo }) };
  if (late) {
    const time = spanText(late.since, view.now);
    const under = isMine
      ? t("day.lateBy", { time })
      : t("day.lateRow", { name: techOf(job), time });
    return { ...base, under, underColor: "late" as const };
  }
  return isMine ? base : { ...base, under: techOf(job) };
}

/** In a list of everyone's jobs, the person sees at once which are theirs. */
const signOf = ({ isMine }: DayJob, { day }: DayOfBoard) =>
  isMine && !day.worksAlone ? { mark: t("day.you") } : {};

function dayRow(one: DayJob, of: DayOfBoard): DayRow {
  const { job, step } = one;
  const { board, view } = of;
  const base = {
    id: job.id,
    title: nameOf(job),
    press: openPress(job, view),
    swipe: swipeOf(one, of),
    forward: forwardOf(one, of),
    ...signOf(one, of),
  };
  if (step !== "needs_tech") {
    return { ...base, line: typeAndPlace(job), end: endOf(one, of), action: null };
  }
  const isAhead = job.scheduledAt !== null && Date.parse(job.scheduledAt) > view.now.getTime();
  const waits = t("day.waiting", { time: spanText(job.scheduledAt ?? job.since, view.now) });
  return {
    ...base,
    line: commas([
      isAhead ? timeOf(job, board) : waits,
      job.customerName ? job.jobType.name : null,
      job.urgent ? t("board.urgent") : null,
    ]),
    end: undefined,
    action: assignAction(job, of).action ?? null,
  };
}

const FURTHEST: readonly DayStep[] = ["arrived", "on_the_way", "accepted"];

/** The open jobs of today the person does themselves, the one they are on first. Not in a business of one: all are theirs. */
export function ownJobs({ steps, worksAlone }: OwnerDay): DayJob[] {
  if (worksAlone) return [];
  return FURTHEST.flatMap(
    (step) => steps.find((one) => one.step === step)?.jobs.filter(({ isMine }) => isMine) ?? [],
  );
}

/** "My jobs", over every other group: the first one has its next step as a button. Null with none. */
export function myJobsGroup(of: DayOfBoard): DayGroup | null {
  const { board, day, view } = of;
  const jobs = ownJobs(day);
  if (jobs.length === 0) return null;
  return {
    id: "mine",
    title: t("day.myJobs"),
    end: t("day.left", { count: jobs.length }),
    rows: jobs.map((one, index) => {
      const { job, step, late } = one;
      const forward = ownStep(one, of);
      const base = {
        id: job.id,
        title: nameOf(job),
        press: openPress(job, view),
        swipe: swipeOf(one, of),
        forward,
      };
      const time = timeOf(job, board);
      if (index === 0 && forward) {
        const { label, press } = forward;
        return {
          ...base,
          line: commas([time, job.address ? shortAddress(job.address) : job.jobType.name]),
          action: { label, spoken: spokenFor(label, job), press },
        };
      }
      const under = late
        ? {
            under: t("day.lateBy", { time: spanText(late.since, view.now) }),
            underColor: "late" as const,
          }
        : { under: t(stepTextKey(step)), underColor: STEP_LOOK[step].color };
      return {
        ...base,
        line: typeAndPlace(job),
        end: { ...(time && { top: time }), ...under },
        action: null,
      };
    }),
  };
}

/** Said once under the first group with jobs to swipe (B925). */
export interface DayHint {
  words: string;
  /** The first job opens and closes once by itself. */
  isPeeking: boolean;
  /** Got it, or any swipe. */
  onDone: () => void;
}

export const hasSwipes = <Press>({ rows }: DayGroup<Press>): boolean =>
  rows.some(({ swipe, forward }) => swipe.length > 0 || Boolean(forward));

/** If a job of this day can be swiped. */
export const canSwipe = (of: DayOfBoard): boolean =>
  [myJobsGroup(of), ...dayGroups(of, null), laterGroup(of)].some(
    (group) => group !== null && hasSwipes(group),
  );

/** The jobs by step, or only those of the pressed tile. `myJobsGroup` has the person's own open ones, unless a tile is pressed. */
export function dayGroups(of: DayOfBoard, only: TileId | null): DayGroup[] {
  const shown: readonly DayStep[] | null = only && TILES[only];
  const own = new Set(only ? [] : ownJobs(of.day));
  return of.day.steps
    .map(({ step, jobs }) => ({ step, jobs: jobs.filter((one) => !own.has(one)) }))
    .filter(({ jobs }) => jobs.length > 0)
    .filter(({ step }) => shown === null || shown.includes(step))
    .map(({ step, jobs }) => ({
      id: step,
      title:
        step === "needs_tech" && of.day.worksAlone ? t("day.notTakenYet") : t(stepTextKey(step)),
      color: STEP_LOOK[step].color,
      rows: jobs.map((one) => dayRow(one, of)),
    }));
}

/** Taken jobs of later days: "Tomorrow" when that is all of them. Null with none. */
export function laterGroup(of: DayOfBoard): DayGroup | null {
  const { board, view } = of;
  const { jobs, count } = board.comingUp;
  if (jobs.length === 0) return null;
  const tomorrow = addDays(board.day, 1);
  const isTomorrow = ({ scheduledAt }: BoardJob) =>
    scheduledAt !== null && businessClock(new Date(scheduledAt), board.timeZone).day === tomorrow;
  const areAllTomorrow = count === jobs.length && jobs.every(isTomorrow);
  return {
    id: "later",
    title: t(areAllTomorrow ? "day.tomorrow" : "day.comingUp"),
    end: t("day.jobs", { count }),
    rows: jobs.map((job) => {
      const isMine = job.techId === view.me.userId;
      const one: DayJob = { job, step: "accepted", isMine, late: null };
      const time = job.scheduledAt ? timeText(job.scheduledAt, board.timeZone) : undefined;
      const top = areAllTomorrow ? time : (timeOf(job, board) ?? undefined);
      return {
        id: job.id,
        title: nameOf(job),
        line: typeAndPlace(job),
        end: { ...(top && { top }), ...(!isMine && { under: techOf(job) }) },
        press: openPress(job, view),
        action: null,
        swipe: swipeOf(one, of),
        forward: startNow(one, of),
        ...signOf(one, of),
      };
    }),
  };
}
