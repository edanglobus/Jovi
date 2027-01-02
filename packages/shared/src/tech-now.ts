// Where a tech is now, in words, for Team and beside the jobs of Today (B904, B915, B914). The board says it.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import { DEFAULT_LOCALE } from "./constants/locales";
import type { Board, BoardJob, TodayTech } from "./contract/jobs";
import { type DayTextKey, type DayTools, dayCustomer } from "./day-card";
import { firstNameOf } from "./first-name";
import { formatTime } from "./format/date";
import type { TextParams } from "./i18n/translator";
import { STEP_LOOK, type StepColor, stepTextKey } from "./job-steps";
import { type DayJob, type OwnerDay, ownerDay } from "./owner-day";
import { offDayText } from "./time-off";

/** The apps' own translator also says the steps ("Arrived"). */
interface Tools extends Pick<DayTools, "span"> {
  t: (key: DayTextKey | ReturnType<typeof stepTextKey>, params?: TextParams) => string;
}

const atJob = ({ customerName, jobType }: BoardJob, t: Tools["t"]) =>
  customerName
    ? t("day.tech.atName", { name: customerName })
    : t("day.tech.at", { place: jobType.name });

/** "At Lucy Hale's", "Next at 1:00 PM"; how late they are is not in it. */
export function techNowLine(tech: TodayTech, timeZone: string, t: Tools["t"]): string {
  const job = tech.now?.job;
  if (job?.status === "arrived") return atJob(job, t);
  if (job?.status === "on_the_way") return t("day.tech.onTheWay", { place: dayCustomer(job) });
  // Its time has come and they have not set off.
  if (job) return t("day.tech.dueAt", { place: dayCustomer(job) });
  if (tech.offUntil) return t("day.tech.offThrough", { day: offDayText(tech.offUntil) });
  if (tech.freeUntil) {
    const time = formatTime(tech.freeUntil, { locale: DEFAULT_LOCALE, timeZone });
    return t("day.tech.nextAt", { time });
  }
  return t(tech.available ? "day.tech.freeNow" : "day.tech.off");
}

/** The job this tech is late to. */
export const techLateJob = ({ steps }: OwnerDay, techId: string) =>
  steps.flatMap(({ jobs }) => jobs).find(({ late, job }) => late && job.techId === techId);

const lateName = ({ job }: DayJob) => firstNameOf(job.customerName) || job.jobType.name;

/** "25 min late to Owen" */
export function techLateLine(day: DayJob, { t, span }: Tools): string | null {
  return day.late && t("day.tech.lateTo", { time: span(day.late.since), name: lateName(day) });
}

export type TechNow = {
  line: string;
  step: { color: StepColor; words: string } | null;
  /** Their line says until when they are off. */
  saysOff: boolean;
};

/** At one job and late to another: the line names the one they are late to. How late is said beside it. */
function nowLine(tech: TodayTech, day: OwnerDay, timeZone: string, tools: Tools): string {
  const late = techLateJob(day, tech.id);
  if (late && late.job.id !== tech.now?.job.id)
    return tools.t("day.tech.late", { name: lateName(late) });
  return techNowLine(tech, timeZone, tools.t);
}

function stepOf(tech: TodayTech, day: OwnerDay, { t, span }: Tools): TechNow["step"] {
  const late = techLateJob(day, tech.id)?.late;
  if (late) return { color: "late", words: t("day.lateBy", { time: span(late.since) }) };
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
export function techsNow(board: Board, now: Date, tools: Tools): ReadonlyMap<string, TechNow> {
  const day = ownerDay(board, { now, me: "" });
  return new Map(
    board.techs.map((tech) => [
      tech.id,
      {
        line: nowLine(tech, day, board.timeZone, tools),
        step: stepOf(tech, day, tools),
        saysOff: !tech.now && Boolean(tech.offUntil),
      },
    ]),
  );
}
