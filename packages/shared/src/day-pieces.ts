// A day's jobs as pieces of one line of 24 hours (B904, B958): beside the jobs of Today and in Team.
import { MINUTES_PER_DAY, placeBlock } from "./calendar";
import type { Calendar } from "./contract/jobs";
import { STEP_LOOK, type StepColor } from "./job-steps";

export interface DayPiece {
  id: string;
  techId: string | null;
  /** Percent of the 24 hours. */
  start: number;
  width: number;
  color: StepColor;
}

type Status = Calendar["jobs"][number]["status"];

export function pieceColor(status: Status): StepColor {
  if (status === "accepted" || status === "on_the_way" || status === "arrived") {
    return STEP_LOOK[status].color;
  }
  return status === "done" ? "done" : "needsTech";
}

export const dayPercent = (minute: number): number => (minute / MINUTES_PER_DAY) * 100;

/** The jobs of this day by the business's clock, inside it. A canceled one takes nobody's time. */
export function placedJobs(
  { day, timeZone }: { day: string; timeZone: string },
  calendar: Calendar | null,
): { job: Calendar["jobs"][number]; startMinute: number; minutes: number }[] {
  return (calendar?.jobs ?? []).flatMap((job) => {
    const { startMinute, minutes } = placeBlock(job, day, timeZone);
    if (job.status === "canceled" || startMinute < 0 || startMinute >= MINUTES_PER_DAY) return [];
    return [{ job, startMinute, minutes: Math.min(minutes, MINUTES_PER_DAY - startMinute) }];
  });
}

/** Each placed job as a piece; who is late is red. */
export const dayPieces = (
  at: { day: string; timeZone: string },
  calendar: Calendar | null,
  late: ReadonlySet<string>,
): DayPiece[] =>
  placedJobs(at, calendar).map(({ job, startMinute, minutes }) => ({
    id: job.id,
    techId: job.techId,
    start: dayPercent(startMinute),
    width: dayPercent(minutes),
    color: late.has(job.id) ? "late" : pieceColor(job.status),
  }));

/** Someone is on the way or at the customer: what the dot of the owner's Today says (B999). */
export const isUnderWay = ({ status }: { status: string }): boolean =>
  status === "on_the_way" || status === "arrived";
