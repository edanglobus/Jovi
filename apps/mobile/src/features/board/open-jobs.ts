// The jobs one row of the board stands for. A row is about one job, but a tech can have more open ones,
// and "2 jobs not closed" is one row: Job actions lists the rest, so each can be opened or canceled.
import { type Board, type BoardJob, businessClock } from "@jovi/shared";
import { type BoardView, tapJob } from "./view";

/** With no time set the board does not say its day, so it counts as from before. */
const isFromBefore = ({ scheduledAt }: BoardJob, { day, timeZone }: Board): boolean =>
  scheduledAt === null || businessClock(new Date(scheduledAt), timeZone).day < day;

/**
 * Taken jobs whose time has come, with no row under Needs you or Your techs (B762): a tech on one job
 * can have the next one due.
 */
export function dueJobs(board: Board): BoardJob[] {
  const { needsYou, techs, openNow } = board;
  const hasRow = new Set([
    ...needsYou.flatMap((item) => (item.reason === "balance" ? [] : [item.job.id])),
    ...techs.flatMap(({ now }) => (now ? [now.job.id] : [])),
  ]);
  const hasNotClosed = needsYou.some(({ reason }) => reason === "not_closed");
  // "2 jobs not closed" is one row for all of them. With no time set the job may be of today: twice is
  // better than nowhere.
  const isNotClosed = (job: BoardJob) =>
    hasNotClosed &&
    job.status !== "accepted" &&
    job.scheduledAt !== null &&
    isFromBefore(job, board);
  return openNow.filter((job) => job.techId !== null && !hasRow.has(job.id) && !isNotClosed(job));
}

/**
 * The tapped job, then the open ones its tech also has, or also not closed, without those that are
 * late or a tech's job now. Only
 * those the person may open or cancel: the sheet has nothing to show for the rest.
 */
export function jobsBehind(tapped: BoardJob, board: Board, view: BoardView): BoardJob[] {
  const { needsYou, techs, openNow } = board;
  const withRow = new Set([
    tapped.id,
    ...needsYou.flatMap((item) => (item.reason === "late" ? [item.job.id] : [])),
    ...techs.flatMap(({ now }) => (now ? [now.job.id] : [])),
  ]);
  const isNotClosed = needsYou.some(
    (item) => item.reason === "not_closed" && item.job.id === tapped.id,
  );
  const others = openNow.filter(
    (job) =>
      job.techId !== null &&
      !withRow.has(job.id) &&
      (job.techId === tapped.techId || (isNotClosed && isFromBefore(job, board))) &&
      tapJob(job, view) !== null,
  );
  return [tapped, ...others];
}
