// Where a tech is now, in words: beside the jobs of Today (B904) and in Team (B915). The board says it.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import {
  type Board,
  type BoardJob,
  type DayJob,
  DEFAULT_LOCALE,
  dayCustomer,
  firstNameOf,
  formatTime,
  type OwnerDay,
  ownerDay,
  STEP_LOOK,
  type StepColor,
  stepTextKey,
  type TodayTech,
} from "@jovi/shared";
import { t } from "../../i18n";
import { offThroughText } from "../ui";
import { spanSince } from "./table";

const possessive = (job: BoardJob) =>
  job.customerName
    ? t("dashboard.day.atName", { name: job.customerName })
    : t("dashboard.day.at", { place: job.jobType.name });

/** "At Lucy Hale's", "Next at 1:00 PM"; how late they are is not in it. */
export function techLine(tech: TodayTech, timeZone: string): string {
  const job = tech.now?.job;
  if (job?.status === "arrived") return possessive(job);
  if (job?.status === "on_the_way") {
    return t("dashboard.techs.onTheWay", { place: dayCustomer(job) });
  }
  // Its time has come and they have not set off.
  if (job) return t("dashboard.techs.dueAt", { place: dayCustomer(job) });
  if (tech.offUntil) return offThroughText(tech.offUntil);
  if (tech.freeUntil) {
    const time = formatTime(tech.freeUntil, { locale: DEFAULT_LOCALE, timeZone });
    return t("dashboard.day.nextAt", { time });
  }
  return t(tech.available ? "dashboard.techs.freeNow" : "dashboard.techs.off");
}

/** The job this tech is late to. */
export const lateJobOf = ({ steps }: OwnerDay, techId: string) =>
  steps.flatMap(({ jobs }) => jobs).find(({ late, job }) => late && job.techId === techId);

/** "25 min late to Owen" */
export function lateLine({ late, job }: DayJob, now: Date): string | null {
  if (!late) return null;
  const name = firstNameOf(job.customerName) || job.jobType.name;
  return t("dashboard.day.lateTo", { time: spanSince(late.since, now), name });
}

export type TechNow = {
  line: string;
  step: { color: StepColor; words: string } | null;
  /** Their line says until when they are off. */
  saysOff: boolean;
};

/** At one job and late to another: the line names the one they are late to. */
function nowLine(tech: TodayTech, day: OwnerDay, timeZone: string, now: Date): string {
  const late = lateJobOf(day, tech.id);
  const words = late && late.job.id !== tech.now?.job.id ? lateLine(late, now) : null;
  return words ?? techLine(tech, timeZone);
}

function stepOf(tech: TodayTech, day: OwnerDay, now: Date): TechNow["step"] {
  const late = lateJobOf(day, tech.id)?.late;
  if (late) {
    return { color: "late", words: t("day.lateBy", { time: spanSince(late.since, now) }) };
  }
  const status = tech.now?.job.status;
  if (status === "arrived" || status === "on_the_way" || status === "accepted") {
    return { color: STEP_LOOK[status].color, words: t(stepTextKey(status)) };
  }
  // Off today, the next one can wait.
  return tech.freeUntil && !tech.offUntil
    ? { color: STEP_LOOK.accepted.color, words: t(stepTextKey("accepted")) }
    : null;
}

/** Everyone on the board, by id. */
export function techsNow(board: Board, now: Date): ReadonlyMap<string, TechNow> {
  const day = ownerDay(board, { now, me: "" });
  return new Map(
    board.techs.map((tech) => [
      tech.id,
      {
        line: nowLine(tech, day, board.timeZone, now),
        step: stepOf(tech, day, now),
        saysOff: !tech.now && Boolean(tech.offUntil),
      },
    ]),
  );
}
