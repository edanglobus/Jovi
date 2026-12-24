// The jobs one row of the board stands for. A row is about one job, but a tech can have more open ones,
// and "2 jobs not closed" is one row: Job actions lists the rest, so each can be opened or canceled.
import { type Board, type BoardJob, businessClock } from "@jovi/shared";
import { type BoardView, tapJob } from "./view";

/**
 * The tapped job, then the open ones with no row of their own: of its tech, or also not closed. Only
 * those the person may open or cancel: the sheet has nothing to show for the rest.
 */
export function jobsBehind(tapped: BoardJob, board: Board, view: BoardView): BoardJob[] {
  const { day, timeZone, needsYou, techs, openNow } = board;
  const withRow = new Set([
    tapped.id,
    ...needsYou.flatMap((item) => (item.reason === "late" ? [item.job.id] : [])),
    ...techs.flatMap(({ now }) => (now ? [now.job.id] : [])),
  ]);
  const isNotClosed = needsYou.some(
    (item) => item.reason === "not_closed" && item.job.id === tapped.id,
  );
  // With no time set the board does not say its day, so it is listed too.
  const isFromBefore = ({ scheduledAt }: BoardJob) =>
    scheduledAt === null || businessClock(new Date(scheduledAt), timeZone).day < day;
  const others = openNow.filter(
    (job) =>
      job.techId !== null &&
      !withRow.has(job.id) &&
      (job.techId === tapped.techId || (isNotClosed && isFromBefore(job))) &&
      tapJob(job, view) !== null,
  );
  return [tapped, ...others];
}
