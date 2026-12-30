// Today in the new look, in words (B904, design/v4/servlex-look/2-web-uses-its-width.webp): the blue card, the
// day's steps, a line for each job, and the team's day beside them. What matters most and where a job stands
// is `ownerDay` of @jovi/shared; the words both apps say are its `dayTexts`.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the owner)
import {
  addDays,
  type Board,
  type BoardJob,
  businessClock,
  type Calendar,
  type DayCardWords,
  type DayJob,
  type DayRowOf,
  type DayRowWords,
  type DayStep,
  DEFAULT_LOCALE,
  dayCardWords,
  dayCustomer,
  dayMoneyText,
  dayOwnRowWords,
  dayRowWords,
  dayTech,
  dayTypeAndPlace,
  firstNameOf,
  formatDate,
  freeSpans,
  lanes,
  type MovableStatus,
  nowLine,
  type OwnerDay,
  ownerDay,
  placeBlock,
  STEP_LOOK,
  type StepColor,
  stepTextKey,
  type TodayTech,
  techLateJob,
} from "@jovi/shared";
import type {
  DayCardProps,
  DayHoursJob,
  DayHoursSpot,
  StepBarPart,
  TeamDayBar,
} from "@jovi/ui/web";
import { personName, t } from "../../i18n";
import { type CloseRights, closeShown, lateLine, spanSince, techLine } from "../jobs";
import { timeLabel } from "../ui";
import { type NowJob, type NowRights, nowJob, timeOf } from "./today";

/** Which buttons the person gets. Display only: the API decides. */
export interface DayRights {
  assign: boolean;
  close: CloseRights;
  now: NowRights;
}

/** A board, its day, and who reads it. */
export interface DayOfBoard {
  board: Board;
  day: OwnerDay;
  now: Date;
  can: DayRights;
}

export const dayOfBoard = (board: Board, now: Date, can: DayRights): DayOfBoard => ({
  board,
  day: ownerDay(board, { now, me: can.now.userId ?? "" }),
  now,
  can,
});

export const cardWords = (
  { board, day, now }: DayOfBoard,
  name: string | null,
  canAdd: boolean,
): DayCardWords =>
  dayCardWords({
    board,
    day,
    now,
    name,
    noJobsLine: canAdd ? t("dashboard.day.noJobsLine") : undefined,
    tools: { t, personName, span: (since) => spanSince(since, now) },
  });

/** Every job of the day is done, and there was at least one. */
export const isAllDone = ({ day }: DayOfBoard): boolean => day.now.kind === "allDone";

export function cardProgress({ day: { progress } }: DayOfBoard): DayCardProps["progress"] {
  const { done, all } = progress;
  const label = all === 0 ? t("day.none") : t("day.progress", { done, count: all });
  return { done, all, label };
}

/** "3 of 8" jobs done ("0" jobs today with none), "$1,575" booked today, "$335" paid so far (only for who may see it). */
export function cardNumbers({ board, day }: DayOfBoard): NonNullable<DayCardProps["numbers"]> {
  const { done, all } = day.progress;
  const { bookedCents, paidCents = board.revenueCents } = board.totals;
  return [
    all === 0
      ? { value: "0", label: t("dashboard.day.jobsToday") }
      : {
          value: t("dashboard.day.doneOf", { done, count: all }),
          label: t("dashboard.day.jobsDone"),
        },
    { value: dayMoneyText(bookedCents), label: t("dashboard.day.booked") },
    ...(paidCents === null
      ? []
      : [{ value: dayMoneyText(paidCents), label: t("dashboard.day.paid") }]),
  ];
}

/** "Not taken yet" where no one has techs. */
const stepTitle = (step: DayStep, worksAlone: boolean) =>
  step === "needs_tech" && worksAlone ? t("day.notTakenYet") : t(stepTextKey(step));

/** No job is of today; one from before may still be open. */
export const isEmptyDay = ({ day, board }: DayOfBoard): boolean =>
  day.steps.length === 0 && board.totals.jobs === 0;

/** What a job goes through, shown empty on a day with no jobs (B953). */
const DAY_STEPS: readonly DayStep[] = ["needs_tech", "accepted", "on_the_way", "arrived", "done"];
const stepsShown = ({ steps }: OwnerDay): OwnerDay["steps"] =>
  steps.length > 0 ? steps : DAY_STEPS.map((step) => ({ step, jobs: [] }));

/** The day's steps as one bar; `only`: the one shown alone. */
export const barParts = ({ day }: DayOfBoard, only: DayStep | null): StepBarPart[] =>
  stepsShown(day).map(({ step, jobs }) => {
    const label = stepTitle(step, day.worksAlone);
    return {
      id: step,
      // Six steps have to fit beside the team; the group below says it whole.
      label: step === "offered" ? t("jobs.list.waiting") : label,
      count: jobs.length,
      spoken: t("day.tile.spoken", { label, count: jobs.length }),
      color: STEP_LOOK[step].color,
      on: step === only,
    };
  });

/** The next step of a job the person does themselves. */
export interface OwnStep {
  to: MovableStatus | "close";
  label: string;
  spoken: string;
}

/** Who can get the job. `isFixed`: the tech is there, so it is changed on the job's own page. */
export interface RowTech {
  id: string | null;
  name: string;
  shownName: string;
  isFixed: boolean;
}

export interface DayRow {
  job: BoardJob;
  time: string;
  title: string;
  mark?: string;
  line?: string;
  /** Null: no tech yet. */
  tech: RowTech | null;
  /** It can go to a tech from here: picked in the row, or dropped on a name. */
  canGive: boolean;
  /** In place of the tech: the next step of the person's own job. */
  step: OwnStep | null;
  /** Shown when the row is pointed at: a job planned for later can be done now instead. */
  startNow: NowJob | null;
  price: string | null;
  cell: RowCell | null;
  /** The same in a phone's window, as the phone app says it (B951). */
  phone: DayRowWords & { mark?: string };
}

export interface DayGroup {
  id: string;
  title: string;
  color?: StepColor;
  end?: string;
  rows: DayRow[];
}

const spokenFor = (button: string, job: BoardJob) => `${button} ${dayCustomer(job)}`;

function ownStep({ job, isMine }: DayJob, { can }: DayOfBoard): OwnStep | null {
  if (!isMine) return null;
  const isAllowed = can.now.actions.includes("job.update_status");
  const step = (to: OwnStep["to"], label: string) => ({ to, label, spoken: spokenFor(label, job) });
  if (job.status === "accepted" && isAllowed) return step("on_the_way", t("dashboard.day.onMyWay"));
  if (job.status === "on_the_way" && isAllowed) return step("arrived", t("dashboard.day.imHere"));
  return job.status === "arrived" && closeShown(job.status, can.close)
    ? step("close", t("dashboard.day.closeJob"))
    : null;
}

/** Until the tech is there. */
const CAN_CHANGE: readonly DayStep[] = ["needs_tech", "offered", "accepted", "on_the_way"];
export const canGive = ({ step }: Pick<DayJob, "step">, { day, can }: DayOfBoard): boolean =>
  can.assign && CAN_CHANGE.includes(step) && !(day.worksAlone && step !== "needs_tech");

/** `isMoney`: how it was paid, so not drawn as a step. */
type RowCell = { color: StepColor; words: string; isMoney?: boolean };

function rowCell({ job, step, late }: DayJob, { now, can }: DayOfBoard): RowCell | null {
  if (step === "done") {
    // Who may not see how it was paid gets the step alone.
    if (job.notPaid) return { color: "late", words: t("jobs.list.notPaid"), isMoney: true };
    if (job.isUnpaid)
      return { color: "accepted", words: t("jobs.list.invoiceSent"), isMoney: true };
    const { paymentMethod } = job;
    if (paymentMethod && can.close.canClose) {
      return { color: "done", words: t(`jobs.list.paid.${paymentMethod}`), isMoney: true };
    }
    return { color: "done", words: t(stepTextKey("done")) };
  }
  if (late) {
    return { color: "late", words: t("day.lateBy", { time: spanSince(late.since, now) }) };
  }
  if (step === "offered") {
    return { color: "waiting", words: t("day.sentTo", { count: job.offeredTo }) };
  }
  const start = job.scheduledAt ?? job.since;
  const isWaiting = step === "needs_tech" && Date.parse(start) <= now.getTime();
  return isWaiting
    ? { color: "needsTech", words: t("day.waiting", { time: spanSince(start, now) }) }
    : null;
}

/** "2:15 PM"; "Dec 29" for a job of another day. */
function rowTime({ scheduledAt, since }: BoardJob, { day, timeZone }: Board): string {
  const at = scheduledAt ?? since;
  return businessClock(new Date(at), timeZone).day === day
    ? timeOf(at, timeZone)
    : formatDate(at, { locale: DEFAULT_LOCALE, timeZone, show: "monthDay" });
}

/** What the shared words of a phone's row need. */
const wordsOf = ({ board, now }: DayOfBoard): DayRowOf => ({
  board,
  now,
  tools: { t, personName, span: (since) => spanSince(since, now) },
});

const nameOnRow = (job: BoardJob, isMine: boolean) =>
  isMine ? t("day.you") : dayTech(job, { personName });

function dayRow(one: DayJob, of: DayOfBoard): DayRow {
  const { job, step, isMine } = one;
  const { board, day, can } = of;
  const place = dayTypeAndPlace(job);
  const line = [place, job.urgent && step !== "done" ? t("dashboard.needsYou.urgent") : null]
    .filter(Boolean)
    .join(", ");
  const cents =
    step === "done" ? (job.notPaid?.totalCents ?? job.amountCents) : (job.quotedPriceCents ?? null);
  const start = job.scheduledAt;
  const isLater = step === "accepted" && start !== null && Date.parse(start) > of.now.getTime();
  return {
    job,
    time: rowTime(job, board),
    title: dayCustomer(job),
    ...(line && { line }),
    tech:
      job.techId === null || day.worksAlone
        ? null
        : {
            id: job.techId,
            name: personName(job.techName),
            shownName: nameOnRow(job, isMine),
            isFixed: !canGive(one, of),
          },
    canGive: canGive(one, of),
    step: null,
    startNow: isLater
      ? nowJob(job, start, {
          title: dayCustomer(job),
          timeZone: board.timeZone,
          rights: can.now,
        })
      : null,
    price: cents === null ? null : dayMoneyText(cents),
    cell: rowCell(one, of),
    phone: {
      ...dayRowWords(one, wordsOf(of)),
      ...(isMine && !day.worksAlone && { mark: t("day.you") }),
    },
  };
}

const FURTHEST: readonly DayStep[] = ["arrived", "on_the_way", "accepted"];

/** The open jobs the person does themselves, the one they are on first. None in a business of one: all are theirs. */
function ownJobs({ steps, worksAlone }: OwnerDay): DayJob[] {
  if (worksAlone) return [];
  return FURTHEST.flatMap(
    (step) => steps.find((one) => one.step === step)?.jobs.filter(({ isMine }) => isMine) ?? [],
  );
}

/**
 * "My jobs" first, its first one with the next step as a button; then the jobs by step, each job once.
 * `only`: the pressed step, or the steps of a pressed tile: all of their jobs and nothing else.
 */
export function dayGroups(of: DayOfBoard, only: readonly DayStep[] | null): DayGroup[] {
  const { day } = of;
  const own = only ? [] : ownJobs(day);
  const mine = new Set(own);
  const groups = day.steps
    .filter(({ step }) => only === null || only.includes(step))
    .map(({ step, jobs }) => ({
      id: step,
      title: stepTitle(step, day.worksAlone),
      color: STEP_LOOK[step].color,
      rows: jobs
        .filter((one) => !mine.has(one))
        // Alone, every job is the person's own, so every one has its next step.
        .map((one) => {
          const row = dayRow(one, of);
          const step = day.worksAlone ? ownStep(one, of) : null;
          return step ? { ...row, step, phone: dayOwnRowWords(one, wordsOf(of), null) } : row;
        }),
    }))
    .filter(({ rows }) => rows.length > 0);
  if (own.length === 0) return groups;
  return [
    {
      id: "mine",
      title: t("day.myJobs"),
      end: t("day.left", { count: own.length }),
      rows: own.map((one, index) => {
        const step = index === 0 ? ownStep(one, of) : null;
        const word = step ? null : t(stepTextKey(one.step));
        return { ...dayRow(one, of), step, phone: dayOwnRowWords(one, wordsOf(of), word) };
      }),
    },
    ...groups,
  ];
}

/** The words of a phone's row with Do it now at its end: the time and who has it go in the line. */
export function wordsBesideNow({ phone: { end, line, mark } }: DayRow): DayRow["phone"] {
  const said = [end?.top, end?.under, line].filter(Boolean).join(", ");
  return { ...(mark && { mark }), line: said };
}

/** Taken jobs of later days: "Tomorrow" when that is all of them. Null with none. */
export function laterGroup(of: DayOfBoard): DayGroup | null {
  const { board, can } = of;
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
      const isMine = job.techId === can.now.userId;
      const row = dayRow({ job, step: "accepted", isMine, late: null }, of);
      const { scheduledAt } = job;
      if (!scheduledAt) return row;
      const time = timeOf(scheduledAt, board.timeZone);
      if (areAllTomorrow) row.phone.end = { ...row.phone.end, top: time };
      return areAllTomorrow
        ? { ...row, time }
        : { ...row, line: [time, row.line].filter(Boolean).join(", ") };
    }),
  };
}

export interface TeamRow {
  id: string;
  name: string;
  shownName: string;
  isMe: boolean;
  line: string;
  color?: StepColor;
  bars: TeamDayBar[];
}

/** The hours beside the jobs: 8 AM to 6 PM, wider for a job or the time now outside them. */
export function shownHours(
  { board, now }: DayOfBoard,
  calendar: Calendar | null,
): { from: number; to: number } {
  const minute = nowLine(now, board.day, board.timeZone);
  const spans = [
    ...(minute === null ? [] : [[minute, minute] as const]),
    ...placedJobs(board, calendar).map(
      ({ startMinute, minutes }) => [startMinute, startMinute + minutes] as const,
    ),
  ];
  return {
    from: Math.min(8, ...spans.map(([start]) => Math.floor(start / 60))),
    to: Math.min(24, Math.max(18, ...spans.map(([, end]) => Math.ceil(end / 60)))),
  };
}

const DAY_MINUTES = 24 * 60;

/** The calendar's jobs of this day by the business's clock, inside it. A canceled one takes nobody's time. */
function placedJobs({ day, timeZone }: Board, calendar: Calendar | null) {
  return (calendar?.jobs ?? []).flatMap((job) => {
    const { startMinute, minutes } = placeBlock(job, day, timeZone);
    if (job.status === "canceled" || startMinute < 0 || startMinute >= DAY_MINUTES) return [];
    return [{ job, startMinute, minutes: Math.min(minutes, DAY_MINUTES - startMinute) }];
  });
}

const percentOf = (minute: number, { from, to }: { from: number; to: number }) =>
  ((minute - from * 60) / ((to - from) * 60)) * 100;

/** Percent of the hours shown; null when the board is of another day than the clock. */
export function nowPercent(
  { board, now }: DayOfBoard,
  hours: { from: number; to: number },
): number | null {
  const minute = nowLine(now, board.day, board.timeZone);
  return minute === null ? null : percentOf(minute, hours);
}

function teamLine(
  tech: TodayTech,
  { board, day, now }: DayOfBoard,
  isMe: boolean,
): { line: string; color?: StepColor } {
  const late = techLateJob(day, tech.id);
  const lateWords = late ? lateLine(late, now) : null;
  if (lateWords) return { line: lateWords, color: "late" };
  const isFree = !tech.now && !tech.offUntil && !tech.freeUntil;
  if (isMe && isFree) return { line: t("dashboard.day.takeOne") };
  return { line: techLine(tech, board.timeZone) };
}

/** Everyone who takes jobs, the reader last, each with their day as pieces of one line. */
export function teamRows(
  of: DayOfBoard,
  calendar: Calendar | null,
  hours: { from: number; to: number },
): TeamRow[] {
  const { board, day, can } = of;
  const late = new Set(
    day.steps.flatMap(({ jobs }) => jobs.filter((one) => one.late).map(({ job }) => job.id)),
  );
  const placed = placedJobs(board, calendar);
  const isMe = ({ id }: TodayTech) => id === can.now.userId;
  const techs = [
    ...board.techs.filter((tech) => !isMe(tech)),
    ...board.techs.filter((tech) => isMe(tech)),
  ];
  return techs.map((tech) => ({
    id: tech.id,
    name: personName(tech.name),
    shownName: isMe(tech) ? t("day.you") : firstNameOf(tech.name) || personName(tech.name),
    isMe: isMe(tech),
    ...teamLine(tech, of, isMe(tech)),
    bars: placed
      .filter(({ job }) => job.techId === tech.id)
      .map(({ job, startMinute, minutes }) => ({
        id: job.id,
        start: percentOf(startMinute, hours),
        width: (minutes / ((hours.to - hours.from) * 60)) * 100,
        color: late.has(job.id) ? "late" : barColor(job.status),
      })),
  }));
}

function barColor(status: BoardJob["status"]): StepColor {
  if (status === "accepted" || status === "on_the_way" || status === "arrived") {
    return STEP_LOOK[status].color;
  }
  return status === "done" ? "done" : "needsTech";
}

/** What is still free of the day of who works alone (B908). */
const ownFree = (
  { board, now }: DayOfBoard,
  { jobs }: Calendar,
  { from, to }: { from: number; to: number },
) => freeSpans({ jobs, day: board.day, timeZone: board.timeZone, now }, from * 60, to * 60);

/** "Free all day", "Free from 1:45 PM"; null: the day ends with a job. */
export function ownFreeWords(
  of: DayOfBoard,
  calendar: Calendar,
  hours: { from: number; to: number },
): string | null {
  const last = ownFree(of, calendar, hours).at(-1);
  if (!last || last.startMinute + last.minutes < hours.to * 60) return null;
  return calendar.jobs.some(({ status }) => status !== "canceled")
    ? t("calendar.assign.freeFrom", { time: timeLabel(last.startMinute) })
    : t("calendar.assign.freeAllDay");
}

const HALF_HOUR = 30;

/** The free hours still ahead, one by one: a press starts a job there. A short piece goes with the hour after it. */
export const ownFreeHours = (
  of: DayOfBoard,
  calendar: Calendar,
  hours: { from: number; to: number },
): Omit<DayHoursSpot, "onPress">[] =>
  ownFree(of, calendar, hours).flatMap(({ startMinute, minutes }) => {
    const end = startMinute + minutes;
    const firstHour = Math.ceil((startMinute + HALF_HOUR) / 60) * 60;
    const starts = [startMinute];
    for (let at = firstHour; at + HALF_HOUR <= end; at += 60) starts.push(at);
    return starts.map((at, index) => ({
      startMinute: at,
      minutes: (starts[index + 1] ?? end) - at,
      words: t("dashboard.day.addAt", { time: timeLabel(at) }),
    }));
  });

/** The day by the hour, for a business of one. */
export function ownHours(
  { board }: DayOfBoard,
  calendar: Calendar | null,
): Omit<DayHoursJob, "onOpen">[] {
  const placed = placedJobs(board, calendar);
  const beside = lanes(
    placed.map(({ job }) => job),
    board.day,
    board.timeZone,
  );
  return placed.map(({ job, startMinute, minutes }) => ({
    id: job.id,
    startMinute,
    minutes,
    title: job.customerName ?? job.jobType.name,
    line: [job.customerName ? job.jobType.name : null, timeOf(job.start, board.timeZone)]
      .filter(Boolean)
      .join(", "),
    color: barColor(job.status),
    lane: beside.get(job.id) ?? { lane: 0, of: 1 },
  }));
}
