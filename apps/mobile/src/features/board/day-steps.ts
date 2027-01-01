// Today's jobs by the step each one stands at, in the order a job goes through them, with the web's
// words. A late job stays at its step and says so there.
// Spec: agent-os/specs/2026-12-27-2350-dashboard-and-insights
import {
  type Board,
  type BoardJob,
  businessClock,
  callUrl,
  firstNameOf,
  openJobsOf,
  paidCents,
  statusWord,
  type TodayItem,
} from "@jovi/shared";
import type { ListRowTone } from "@jovi/ui";
import type { Href } from "expo-router";
import { personName, t } from "../../i18n";
import { type NowJob, nowJob } from "../do-now";
import { jobRowRoute } from "../job-routes";
import { commas, dayText, jobTitle, lateLine, moneyText, spanText, timeText } from "../job-words";
import { owedAmount } from "../not-paid";
import { whoTakesItRoute } from "../who-takes-it";
import type { NeedButton } from "./needs-you";
import { type BoardView, may, tapJob } from "./view";

const OPEN_STEPS = ["needs_tech", "offered", "accepted", "on_the_way", "arrived"] as const;
type OpenStep = (typeof OPEN_STEPS)[number];

export interface StepRow {
  id: string;
  title: string;
  /** The customer, the strong part of `title`. */
  lead: string | undefined;
  line: string;
  tone: ListRowTone;
  isLate: boolean;
  button: NeedButton | null;
  /** The job its "Do it now" is about. */
  now: NowJob | null;
  /** The job whose Job actions a tap opens. */
  job: BoardJob | null;
  /** The page a tap opens. */
  href: Href | null;
}

type LateItem = Extract<TodayItem, { reason: "late" }>;

function stepOf(job: BoardJob): OpenStep | null {
  const word = statusWord(job.status);
  if (word === "done" || word === "canceled") return null;
  return word === "needs_tech" && job.offeredTo > 0 ? "offered" : word;
}

const startOf = ({ scheduledAt, since }: BoardJob): number => Date.parse(scheduledAt ?? since);
const nameFor = (button: string, title: string) => t("today.buttonFor", { button, title });

/** "1:30 PM", with its day when that is not today; null with no set time. */
function whenText({ scheduledAt }: BoardJob, { day, timeZone }: Board): string | null {
  if (!scheduledAt) return null;
  const isToday = businessClock(new Date(scheduledAt), timeZone).day === day;
  return commas([isToday ? null : dayText(scheduledAt, timeZone), timeText(scheduledAt, timeZone)]);
}

function openWords(job: BoardJob, step: OpenStep, board: Board, now: Date) {
  const isWaiting = startOf(job) <= now.getTime();
  const time = spanText(job.scheduledAt ?? job.since, now);
  const when = whenText(job, board);
  const waiting = when ? t("board.waitingSince", { when, time }) : t("board.waiting", { time });
  return {
    line: commas([
      isWaiting ? waiting : when,
      step === "offered" ? t("board.offeredTo", { count: job.offeredTo }) : null,
      job.urgent ? t("board.urgent") : null,
    ]),
    tone: isWaiting ? ("warning" as const) : ("neutral" as const),
  };
}

/** A job that needs a tech, or waits for one's answer. */
function openRow(job: BoardJob, step: OpenStep, board: Board, view: BoardView) {
  const { businessId, businesses, me } = view;
  const label = t("whoTakesIt.assign");
  const assign = whoTakesItRoute(job, businessId, businesses);
  return {
    ...openWords(job, step, board, view.now),
    button: assign ? { label, name: nameFor(label, jobTitle(job)), href: assign } : null,
    href: jobRowRoute(job, businesses[businessId] ?? [], businessId, me),
  };
}

function lateRow({ job, lateSince, techPhone }: LateItem, { now }: BoardView) {
  const tech = firstNameOf(job.techName) || personName(job.techName);
  // With no set time there is no start to wait for.
  const start = job.scheduledAt ?? lateSince;
  const words = lateLine({ tech, status: job.status, start, lateSince }, now);
  const label = t("board.callTech", { name: tech });
  return {
    ...words,
    isLate: words.tone === "error",
    button: techPhone
      ? { label, name: nameFor(label, jobTitle(job)), url: callUrl(techPhone) }
      : null,
  };
}

function takenRow(job: BoardJob, step: OpenStep, board: Board, view: BoardView) {
  const { now, businessId, businesses, me } = view;
  const isAhead = job.scheduledAt !== null && Date.parse(job.scheduledAt) > now.getTime();
  const isDue = step === "accepted" && !isAhead;
  return {
    line: commas([isDue ? t("board.dueNow") : whenText(job, board), personName(job.techName)]),
    now:
      isAhead && step === "accepted" && job.scheduledAt
        ? nowJob(
            { ...job, businessId, title: jobTitle(job), start: job.scheduledAt },
            {
              userId: me.userId,
              actions: businesses[businessId] ?? [],
              timeZone: board.timeZone,
            },
          )
        : null,
  };
}

function rowOf(job: BoardJob, step: OpenStep, board: Board, view: BoardView): StepRow {
  const base = {
    id: job.id,
    title: jobTitle(job),
    lead: job.customerName ?? undefined,
    tone: "neutral" as const,
    isLate: false,
    button: null,
    now: null,
    job: null,
    href: null,
  };
  if (step === "needs_tech" || step === "offered") {
    return { ...base, ...openRow(job, step, board, view) };
  }
  const late = board.needsYou.find(
    (item): item is LateItem => item.reason === "late" && item.job.id === job.id,
  );
  const words = late ? lateRow(late, view) : takenRow(job, step, board, view);
  return { ...base, job: tapJob(job, view), ...words };
}

/** "3", "1 of 3 late", or "1 late" when that is all of them. */
function countText(total: number, late: number): string {
  if (late === 0) return String(total);
  return late === total
    ? t("board.step.late", { count: late })
    : t("board.step.someLate", { count: late, total });
}

/** The open steps that have a job, each with its jobs by start. */
export function stepCards(board: Board, view: BoardView) {
  const jobs = openJobsOf(board).sort((a, b) => startOf(a) - startOf(b));
  return OPEN_STEPS.map((step) => {
    const rows = jobs
      .filter((job) => stepOf(job) === step)
      .map((job) => rowOf(job, step, board, view));
    const late = rows.filter(({ isLate }) => isLate).length;
    return {
      step,
      title: step === "offered" ? t("board.step.offered") : t(`status.${step}`),
      line: t(`board.step.line.${step}`),
      count: countText(rows.length, late),
      hasLate: late > 0,
      rows,
    };
  }).filter(({ rows }) => rows.length > 0);
}

/** What stands where the steps would, on a day with no job at all; null otherwise. */
export function emptyDay(board: Board, view: BoardView) {
  if (board.totals.jobs > 0 || board.closed.length > 0 || openJobsOf(board).length > 0) return null;
  const line = may(view, "job.create") ? t("board.nothingBookedBody") : null;
  return { title: t("board.nothingBooked"), line };
}

function closedRow(job: BoardJob, { businessId, businesses, me }: BoardView) {
  const isDone = job.status === "done";
  const paid = paidCents(job);
  return {
    id: job.id,
    title: jobTitle(job),
    lead: job.customerName ?? undefined,
    line: job.techId ? personName(job.techName) : undefined,
    amount: owedAmount(job) ?? (isDone && paid !== null ? moneyText(paid) : null),
    href: jobRowRoute(job, businesses[businessId] ?? [], businessId, me),
  };
}

/** The last step, with the day's money on its band; null with none. */
export function doneCard(board: Board, view: BoardView) {
  const rows = board.closed.filter(({ status }) => status === "done");
  if (rows.length === 0) return null;
  return {
    title: t("status.done"),
    line: t("board.step.line.done"),
    amount: moneyText(board.revenueCents),
    rows: rows.map((job) => closedRow(job, view)),
  };
}

/** Beside the steps: a canceled job is at none of them. Null with none. */
export function canceledCard(board: Board, view: BoardView) {
  const rows = board.closed.filter(({ status }) => status === "canceled");
  if (rows.length === 0) return null;
  return {
    title: t("status.canceled"),
    line: undefined,
    amount: undefined,
    rows: rows.map((job) => closedRow(job, view)),
  };
}
