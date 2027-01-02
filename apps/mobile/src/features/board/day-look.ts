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
  type DayCardAct,
  type DayJob,
  type DayRowOf,
  type DayStep,
  type DayTileId,
  dayCardWords,
  dayCustomer,
  dayNumbers,
  dayOwnRowWords,
  dayRowTime,
  dayRowWords,
  dayTech,
  dayTileSteps,
  dayTypeAndPlace,
  isUnderWay,
  type OwnerDay,
  ownerDay,
  STEP_LOOK,
  type StepColor,
  stepTextKey,
  dayTiles as tilesOf,
} from "@jovi/shared";
import type { DayCardProps, JobRowProps, StepTile } from "@jovi/ui";
import type { Href } from "expo-router";
import { personName, t } from "../../i18n";
import { type NowJob, nowJob } from "../do-now";
import { jobRowRoute } from "../job-routes";
import { type JobMove, nextStep, stepWords } from "../job-steps";
import { callLabel, callTechLabel, spanText, timeText } from "../job-words";
import { changeTechRoute, whoTakesItRoute } from "../who-takes-it";
import { type BoardView, may, tapJob } from "./view";

/** What a press does: the phone's own app, a page, Job actions, or a call that reads its number first. */
export type DayPress =
  | { url: string }
  | { href: Href }
  | { job: BoardJob }
  | { callCustomerOf: string }
  | { callTechOf: string }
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
  extends Pick<JobRowProps, "title" | "mark" | "live" | "line" | "end" | "isLit"> {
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

const nameOf = dayCustomer;
const techOf = (job: BoardJob) => dayTech(job, { personName });
const spokenFor = (button: string, job: BoardJob) => `${button} ${nameOf(job)}`;

const typeAndPlace = dayTypeAndPlace;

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

function assignAction(job: BoardJob, { day, view }: DayOfBoard): Pick<Card, "action"> {
  const href = whoTakesItRoute(job, view.businessId, view.businesses);
  const label = t(day.worksAlone ? "day.take" : "whoTakesIt.assign");
  return href ? { action: { label, spoken: spokenFor(label, job), press: { href } } } : {};
}

function cardAction(act: DayCardAct, of: DayOfBoard): Pick<Card, "action"> {
  const { job } = act;
  if (act.kind === "assign") return assignAction(job, of);
  if (act.kind === "call") {
    const label = t("day.call");
    const press = { url: callUrl(act.phone) };
    return { action: { label, spoken: `${label} ${techOf(job)}`, press } };
  }
  const press = openPress(job, of.view);
  const label = t("day.open");
  return press ? { action: { label, spoken: spokenFor(label, job), press } } : {};
}

/** The one thing that matters now. `name`: the person's first name. */
export function dayCard(of: DayOfBoard, name: string | null): Card {
  const { board, day, view } = of;
  const { act, ...words } = dayCardWords({
    board,
    day,
    now: view.now,
    name,
    noJobsLine: may(view, "job.create") ? t("board.nothingBookedBody") : undefined,
    tools: { t, personName, span: (since) => spanText(since, view.now) },
  });
  return { ...words, ...(act && cardAction(act, of)) };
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

/** The four counts over the jobs. */
export const dayTiles = (day: OwnerDay, only: DayTileId | null): StepTile[] =>
  tilesOf(day, only, { t });

/** Booked, paid so far and left for the owner. */
export const dayMoney = (board: Board) => dayNumbers(board, { t });

/** Calls the tech who has the job. An outside tech is not among the board's: their number is read at the press. */
function pressOnTech({ job, step, isMine }: DayJob, { board, view }: DayOfBoard): DayPress | null {
  if (step === "done" || isMine || !job.techId) return null;
  const tech = board.techs.find(({ id }) => id === job.techId);
  if (tech) return tech.phone ? { url: callUrl(tech.phone) } : null;
  return job.techName && may(view, "team.manage") ? { callTechOf: job.id } : null;
}

/** Who to call about a job: its tech until it is done (B996), else the customer. The other number is on the job's page. */
function callOf(one: DayJob, of: DayOfBoard): SwipeWords[] {
  const { job } = one;
  const { view } = of;
  const callTech = pressOnTech(one, of);
  if (callTech) return [{ id: "tech", label: callTechLabel(job), icon: "phone", press: callTech }];
  if (!may(view, "customer.view") || (job.customerName === null && !job.address)) return [];
  const press = { callCustomerOf: job.id };
  return [{ id: "customer", label: callLabel(job.customerName), icon: "phone", press }];
}

/** Two at most: a call, and who goes. */
function swipeOf(one: DayJob, of: DayOfBoard): SwipeWords[] {
  const { job, step, isMine } = one;
  const { businessId, businesses, waiting } = of.view;
  // While a step waits on the phone the API still has the old one: nobody else can take the job over.
  const isWaiting = isMine && waiting?.has(job.id);
  const change =
    step === "done" || of.day.worksAlone || isWaiting
      ? null
      : changeTechRoute(job, businessId, businesses);
  return [
    ...callOf(one, of),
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

/** What the shared words of a row need. */
const wordsOf = ({ board, view }: DayOfBoard): DayRowOf => ({
  board,
  now: view.now,
  tools: { t, personName, span: (since) => spanText(since, view.now) },
});

/** In a list of everyone's jobs, the person sees at once which are theirs. */
const signOf = ({ isMine }: DayJob, { day }: DayOfBoard) =>
  isMine && !day.worksAlone ? { mark: t("day.ownedByYou") } : {};

/** Someone is on the way or at the customer: the dot of the owner's Today. */
const liveOf = ({ job }: DayJob) => (isUnderWay(job) ? { live: t("day.live") } : {});

function dayRow(one: DayJob, of: DayOfBoard): DayRow {
  const { job, step } = one;
  const { view } = of;
  return {
    id: job.id,
    title: nameOf(job),
    press: openPress(job, view),
    swipe: swipeOf(one, of),
    forward: forwardOf(one, of),
    ...signOf(one, of),
    ...liveOf(one),
    ...dayRowWords(one, wordsOf(of)),
    action: step === "needs_tech" ? (assignAction(job, of).action ?? null) : null,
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
  const { day, view } = of;
  const jobs = ownJobs(day);
  if (jobs.length === 0) return null;
  return {
    id: "mine",
    title: t("day.myJobs"),
    end: t("day.left", { count: jobs.length }),
    rows: jobs.map((one, index) => {
      const { job, step } = one;
      const forward = ownStep(one, of);
      const button = index === 0 ? forward : null;
      return {
        id: job.id,
        title: nameOf(job),
        press: openPress(job, view),
        swipe: swipeOf(one, of),
        forward,
        ...liveOf(one),
        ...dayOwnRowWords(one, wordsOf(of), button ? null : t(stepTextKey(step))),
        action: button && {
          label: button.label,
          spoken: spokenFor(button.label, job),
          press: button.press,
        },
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
export function dayGroups(of: DayOfBoard, only: DayTileId | null): DayGroup[] {
  const shown: readonly DayStep[] | null = only && dayTileSteps(only);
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

/** The job just sent is the first thing on Today while it waits for its answer (B957), with who was asked. */
export function sentFirst(
  groups: readonly DayGroup[],
  sent: { jobId: string; name: string | null; isLit: boolean } | null,
): DayGroup[] {
  const group = groups.find(({ id, rows }) => id === "offered" && rows.some(isSent));
  if (!sent || !group) return [...groups];
  const [row] = group.rows.filter(isSent);
  if (!row) return [...groups];
  const end = sent.name ? { ...row.end, under: sent.name } : row.end;
  const rows = [
    { ...row, ...(end && { end }), isLit: sent.isLit },
    ...group.rows.filter((one) => one !== row),
  ];
  return [{ ...group, rows }, ...groups.filter((one) => one !== group)];

  function isSent({ id }: DayRow) {
    return id === sent?.jobId;
  }
}

/** No job at all today in any business, open or done (B937). */
export const nothingToday = (days: readonly DayOfBoard[]): boolean =>
  days.length > 0 && days.every(({ board, day }) => board.totals.jobs === 0 && !day.steps.length);

/** The small card of a day with nothing left: when tomorrow starts, or that new ones can still come in. */
export function quietDay(days: readonly DayOfBoard[]): { title: string; line: string } {
  if (!nothingToday(days)) return { title: t("day.quietMore"), line: t("day.quietLine") };
  const starts = days
    .flatMap(({ board }) => {
      const tomorrow = addDays(board.day, 1);
      return board.comingUp.jobs.flatMap(({ scheduledAt: at }) =>
        at && businessClock(new Date(at), board.timeZone).day === tomorrow
          ? [{ at, timeZone: board.timeZone }]
          : [],
      );
    })
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const [first] = starts;
  return {
    title: t("nothingToday.title"),
    line: first
      ? t("nothingToday.tomorrow", {
          time: timeText(first.at, first.timeZone).replace(" ", "\u00a0"),
        })
      : t("nothingToday.free"),
  };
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
    color: "accepted",
    end: t("day.jobs", { count }),
    rows: jobs.map((job) => {
      const isMine = job.techId === view.me.userId;
      const one: DayJob = { job, step: "accepted", isMine, late: null };
      const time = job.scheduledAt ? timeText(job.scheduledAt, board.timeZone) : undefined;
      const top = areAllTomorrow ? time : dayRowTime(job, board);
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
