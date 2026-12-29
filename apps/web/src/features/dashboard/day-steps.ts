// Today's jobs by the step each one stands at, in the order a job goes through them, so an owner reads
// where every job is without opening one. A late job stays at its step and says so there.
// Spec: agent-os/specs/2026-12-27-2350-dashboard-and-insights
import {
  type Board,
  type BoardJob,
  type Calendar,
  type CalendarJob,
  DEFAULT_LOCALE,
  firstNameOf,
  formatDate,
  lateNote,
  paidCents,
  statusWord,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { type CloseRights, closeShown, originalText, spanSince } from "../jobs";
import {
  dayOf,
  joined,
  money,
  type NowJob,
  type NowRights,
  nowJob,
  timeOf,
  typeAndNumber,
} from "./today";

export const DAY_STEPS = [
  "needs_tech",
  "offered",
  "accepted",
  "on_the_way",
  "arrived",
  "done",
] as const;
export type DayStep = (typeof DAY_STEPS)[number];

/** The one button of a row: what moves the job on from where it stands. */
export type StepButton =
  | { kind: "assign"; job: BoardJob }
  | { kind: "call"; name: string | null; phone: string }
  | { kind: "close" }
  | { kind: "now"; job: NowJob };

/** Late and waiting can't wait; a long drive before the start is only said. */
export type Note = "late" | "waiting" | "on_the_way";

export interface StepRow {
  id: string;
  /** "2:15 PM"; for a job of another day "Dec 28", with the time on its line. */
  time: string;
  title: string;
  /** Who has it, and what its time says: "Dana is 3 h 48 min late". */
  line: string;
  note: Note | null;
  /** Null when no price is set. */
  price: string | null;
  button: StepButton | null;
}

export interface StepRights {
  assign: boolean;
  close: CloseRights;
  now: NowRights;
}

/** A job of the day with what the board knows of it. The two reads can be a moment apart. */
interface DayJob {
  job: CalendarJob;
  held: BoardJob | undefined;
  techName: string | null;
  lateSince: string | null;
  techPhone: string | null;
}

/** A job that can't wait or is being done but starts on another day, or while the day is not read yet. */
const fromBoard = (job: BoardJob, start = job.scheduledAt ?? job.since): CalendarJob => ({
  ...job,
  address: "",
  start,
  minutes: 1,
  quotedPriceCents: null,
  lateSince: null,
  techPhone: null,
});

function dayJobs(board: Board, calendar: Calendar | null): DayJob[] {
  const items = new Map(
    board.needsYou.flatMap((item) =>
      item.reason === "late" || item.reason === "no_tech" ? [[item.job.id, item] as const] : [],
    ),
  );
  const onBoard = new Map(
    [
      ...board.techs.flatMap(({ now }) => (now ? [now.job] : [])),
      ...board.openNow,
      ...board.today,
      ...board.closed,
    ].map((job) => [job.id, job]),
  );
  const listed = calendar?.jobs ?? [];
  const ids = new Set(listed.map((job) => job.id));
  // A tech can be at a job planned for a later day; one of an earlier day is under Needs you.
  const early = board.techs.flatMap(({ now }) =>
    now && dayOf(now.start, board.timeZone) >= board.day && !items.has(now.job.id) ? [now] : [],
  );
  const others = [
    ...[...items.values()].map(({ job }) => fromBoard(job)),
    ...early.map(({ job, start }) => fromBoard(job, start)),
  ].filter((job) => !ids.has(job.id));
  return [...listed, ...others]
    .toSorted((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .map((job) => {
      const item = items.get(job.id);
      const held = onBoard.get(job.id) ?? item?.job;
      const late = item?.reason === "late" ? item : job;
      const name = calendar?.techs.find((tech) => tech.id === job.techId)?.name;
      return {
        job,
        held,
        techName: held?.techName ?? name ?? null,
        lateSince: late.lateSince,
        techPhone: late.techPhone,
      };
    });
}

function stepOf({ job, held }: DayJob): DayStep | null {
  const word = statusWord(job.status);
  if (word === "canceled") return null;
  if (word !== "needs_tech") return word;
  return (held?.offeredTo ?? job.offeredTo) > 0 ? "offered" : word;
}

const isOpen = (step: DayStep) => step === "needs_tech" || step === "offered";

function noteOf(
  { job, lateSince, techName }: DayJob,
  step: DayStep,
  now: Date,
): { kind: Note; text: string } | null {
  if (step === "done") return null;
  if (isOpen(step)) {
    if (Date.parse(job.start) > now.getTime()) return null;
    const time = spanSince(job.start, now);
    return { kind: "waiting", text: t("dashboard.needsYou.waiting", { time }) };
  }
  const late = lateNote({ status: job.status, start: job.start, lateSince }, now);
  if (!late) return null;
  const time = spanSince(late.since, now);
  const name = firstNameOf(techName) || personName(techName);
  return late.kind === "late"
    ? { kind: "late", text: t("dashboard.needsYou.late", { name, time }) }
    : { kind: "on_the_way", text: joined([name, t("status.on_the_way_for", { time })]) };
}

function buttonOf(
  day: DayJob,
  step: DayStep,
  title: string,
  look: { timeZone: string; now: Date; can: StepRights; hasNote: boolean },
): StepButton | null {
  const { job, held, techName, techPhone } = day;
  const { can, now, timeZone, hasNote } = look;
  if (step === "done") return null;
  if (isOpen(step)) return can.assign && held ? { kind: "assign", job: held } : null;
  if (hasNote && techPhone && step !== "arrived") {
    return { kind: "call", name: techName, phone: techPhone };
  }
  // A job for "now" starts when it is made, which the page's minute clock may not have reached.
  const hasStarted = held?.scheduledAt === null || Date.parse(job.start) <= now.getTime();
  if (closeShown(job.status, can.close) && (step === "arrived" || hasStarted)) {
    return { kind: "close" };
  }
  const later = hasStarted
    ? null
    : nowJob({ ...job, techName }, job.start, { title, timeZone, rights: can.now });
  return later && { kind: "now", job: later };
}

/** "Kevin Brooks · Car key"; with no name its type and number, or its type alone when the board is a moment behind. */
function titleOf({ job, held }: DayJob): string {
  const type = job.jobType.name;
  const customer = held?.customerName ?? job.customerName;
  if (customer) return joined([customer, type]);
  return held ? typeAndNumber(held) : type;
}

const priceOf = ({ job, held }: DayJob, step: DayStep): number | null => {
  if (step !== "done") return job.quotedPriceCents;
  if (held?.notPaid) return held.notPaid.totalCents;
  return held ? paidCents(held) : null;
};

/** What an open job adds: who was asked, and that it is urgent. */
const askedParts = ({ job, held }: DayJob, step: DayStep) => [
  step === "offered"
    ? t("dashboard.needsYou.offeredTo", { count: held?.offeredTo ?? job.offeredTo })
    : null,
  isOpen(step) && job.urgent ? t("dashboard.needsYou.urgent") : null,
];

function stepRow(
  day: DayJob,
  step: DayStep,
  board: Board,
  { now, can }: { now: Date; can: StepRights },
): StepRow {
  const { job, techName } = day;
  const { timeZone } = board;
  const title = titleOf(day);
  const cents = priceOf(day, step);
  const note = noteOf(day, step, now);
  const time = timeOf(job.start, timeZone);
  const isToday = dayOf(job.start, timeZone) === board.day;
  return {
    id: job.id,
    time: isToday
      ? time
      : formatDate(job.start, { locale: DEFAULT_LOCALE, timeZone, show: "monthDay" }),
    title,
    line: joined([
      isToday ? null : time,
      note?.text ?? (job.techId ? personName(techName) : null),
      ...askedParts(day, step),
      originalText(job, timeZone),
    ]),
    note: note?.kind ?? null,
    price: cents === null ? null : money(cents),
    button: buttonOf(day, step, title, { timeZone, now, can, hasNote: note !== null }),
  };
}

/** The steps that have a job, each with its jobs by start. `calendar`: null until it is read. */
export function daySteps(
  board: Board,
  calendar: Calendar | null,
  look: { now: Date; can: StepRights },
): { step: DayStep; rows: StepRow[] }[] {
  const jobs = dayJobs(board, calendar).map((day) => ({ day, step: stepOf(day) }));
  return DAY_STEPS.map((step) => ({
    step,
    rows: jobs.filter((one) => one.step === step).map(({ day }) => stepRow(day, step, board, look)),
  })).filter(({ rows }) => rows.length > 0);
}
