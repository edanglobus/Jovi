// The open jobs a row of the board stands for (every open job: `openJobsOf` in @jovi/shared): a tech can have more open ones than one,
// and "2 jobs not closed" is one row: Job actions lists the rest, so each can be opened or canceled.
import { type Board, type BoardJob, businessClock } from "@jovi/shared";
import { type BoardView, tapJob } from "./view";

/** With no time set the board does not say its day, so it counts as from before. */
const isFromBefore = ({ scheduledAt }: BoardJob, { day, timeZone }: Board): boolean =>
  scheduledAt === null || businessClock(new Date(scheduledAt), timeZone).day < day;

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
