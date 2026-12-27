// Your techs, Rest of today, Coming up and Closed today in words (B352, design/v4/ux-review/phone-owner-today.png,
// design/v4/empty-states/phone-today.png). The API picks and orders every row; this only says it.
// Specs: agent-os/specs/2026-12-24-0040-phone-today-v4, 2026-12-26-1930-today-shows-waiting-jobs
import { type Board, type BoardJob, businessClock, statusWord, type TodayTech } from "@jovi/shared";
import { personName, t } from "../../i18n";
import { nowJob } from "../do-now";
import { commas, dayAhead, jobRowRoute, jobTitle, moneyText, timeText } from "../job-words";
import { offThroughText } from "../time-off";
import { dueJobs } from "./open-jobs";
import { type BoardView, may, tapJob } from "./view";

const PLACES = {
  on_the_way: "board.techs.onTheWay",
  arrived: "board.techs.at",
} as const;

function placeLine({ job, start }: NonNullable<TodayTech["now"]>, timeZone: string): string {
  const words = { place: job.customerName ?? jobTitle(job), time: timeText(start, timeZone) };
  const isMoving = job.status === "on_the_way" || job.status === "arrived";
  return t(isMoving ? PLACES[job.status as keyof typeof PLACES] : "board.techs.dueAt", words);
}

/** Where a tech is, or until when they are free. A job now wins over being off. */
function techLine({ now, available, freeUntil, offUntil }: TodayTech, timeZone: string): string {
  if (now) {
    return commas([placeLine(now, timeZone), available ? null : t("board.techs.offToo")]);
  }
  if (offUntil) return offThroughText(offUntil);
  if (!available) return t("board.techs.off");
  return freeUntil
    ? t("board.techs.freeUntil", { time: timeText(freeUntil, timeZone) })
    : t("board.techs.freeNow");
}

export function techsCard(board: Board, view: BoardView) {
  const rows = board.techs.map((tech) => ({
    id: tech.id,
    name: personName(tech.name),
    line: techLine(tech, board.timeZone),
    /** The job they are on, else their next one today. */
    job: tapJob(tech.now?.job ?? board.today.find((job) => job.techId === tech.id), view),
  }));
  const href = may(view, "team.manage") ? (`/team/invite/${view.businessId}` as const) : null;
  return { rows, empty: rows.length === 0 ? { title: t("board.techs.none"), href } : null };
}

const techOf = (job: BoardJob) => (job.techId ? personName(job.techName) : null);

/** No jobs today shows where they will be; jobs but none later is only a line. */
function emptyLater(board: Board, view: BoardView) {
  if (board.totals.jobs > 0) return { title: t("board.nothingLater"), line: null, outline: false };
  const line = may(view, "job.create") ? t("board.nothingBookedBody") : null;
  return { title: t("board.nothingBooked"), line, outline: true };
}

const nowOf = (job: BoardJob, { timeZone }: Board, { businessId, businesses, me }: BoardView) =>
  job.scheduledAt
    ? nowJob(
        { ...job, businessId, title: jobTitle(job), start: job.scheduledAt },
        { userId: me.userId, actions: businesses[businessId] ?? [], timeZone },
      )
    : null;

const dueWord = ({ status }: BoardJob) =>
  status === "accepted" ? t("board.dueNow") : t(`status.${statusWord(status)}`);

/**
 * What is due with no row of its own, then what starts later today. A job that needs a tech has its row under
 * Needs you; no rows and no `empty` when only those are left.
 */
export function laterCard(board: Board, view: BoardView) {
  const needsTech = new Set(
    board.needsYou.flatMap((item) => (item.reason === "no_tech" ? [item.job.id] : [])),
  );
  const later = board.today.filter(({ id }) => !needsTech.has(id));
  const rowOf = (job: BoardJob, when: string | null) => ({
    id: job.id,
    title: jobTitle(job),
    lead: job.customerName ?? undefined,
    line: commas([when, techOf(job)]),
    job: tapJob(job, view),
  });
  const rows = [
    ...dueJobs(board).map((job) => ({ ...rowOf(job, dueWord(job)), now: null })),
    ...later.map((job) => ({
      ...rowOf(job, job.scheduledAt ? timeText(job.scheduledAt, board.timeZone) : null),
      now: nowOf(job, board, view),
    })),
  ];
  const isEmpty = rows.length === 0 && board.today.length === 0;
  return { rows, empty: isEmpty ? emptyLater(board, view) : null };
}

/** Taken jobs of later days, or null with none. */
export function comingUpCard(board: Board, view: BoardView) {
  const { day, timeZone, comingUp } = board;
  if (comingUp.jobs.length === 0) return null;
  const whenOf = (at: string) => [
    dayAhead(businessClock(new Date(at), timeZone).day, day),
    timeText(at, timeZone),
  ];
  const hidden = comingUp.count - comingUp.jobs.length;
  return {
    count: comingUp.count,
    rows: comingUp.jobs.map((job) => ({
      id: job.id,
      title: jobTitle(job),
      lead: job.customerName ?? undefined,
      line: commas([...(job.scheduledAt ? whenOf(job.scheduledAt) : []), techOf(job)]),
      job: tapJob(job, view),
      now: nowOf(job, board, view),
    })),
    /** The last line, when the API lists only the first ones. */
    more: hidden > 0 ? t("board.more", { count: hidden }) : null,
  };
}

/** Null with none: the design has no such card, so it shows only when it says something. */
export function closedCard(board: Board, { businessId, businesses, me }: BoardView) {
  if (board.closed.length === 0) return null;
  return {
    amount: moneyText(board.revenueCents),
    rows: board.closed.map((job) => {
      const isDone = job.status === "done";
      return {
        id: job.id,
        title: jobTitle(job),
        lead: job.customerName ?? undefined,
        line: commas([techOf(job), isDone ? null : t("board.canceled")]),
        amount: isDone && job.amountCents !== null ? moneyText(job.amountCents) : null,
        href: jobRowRoute(job, businesses[businessId] ?? [], businessId, me),
      };
    }),
  };
}
