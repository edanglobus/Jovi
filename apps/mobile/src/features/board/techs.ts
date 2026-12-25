// Your techs, Later today and Closed today in words (B352, design/v4/ux-review/phone-owner-today.png,
// design/v4/empty-states/phone-today.png). The API picks and orders every row; this only says it.
// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4
import type { Board, BoardJob, TodayTech } from "@jovi/shared";
import { personName, t } from "../../i18n";
import { commas, jobRowRoute, jobTitle, moneyText, timeText } from "../job-words";
import { offThroughText } from "../time-off";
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

export function laterCard(board: Board, view: BoardView) {
  const rows = board.today.map((job) => ({
    id: job.id,
    title: jobTitle(job),
    line: commas([job.scheduledAt ? timeText(job.scheduledAt, board.timeZone) : null, techOf(job)]),
    job: tapJob(job, view),
  }));
  return { rows, empty: rows.length === 0 ? emptyLater(board, view) : null };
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
        line: commas([techOf(job), isDone ? null : t("board.canceled")]),
        amount: isDone && job.amountCents !== null ? moneyText(job.amountCents) : null,
        href: jobRowRoute(job, businesses[businessId] ?? [], businessId, me),
      };
    }),
  };
}
