// What a row and a group of Jobs show in the new look (B909, design/v4/servlex-look 21, 31): the customer alone in the
// title, the work under it, and at the end the time or the money over the step, in its color. The words and the
// button are those of jobs-tab.ts; the two looks stand side by side until B920.
import {
  type JobListItem,
  type JobsTableRow,
  jobStep,
  STEP_LOOK,
  type StepColor,
  shortAddress,
  stepTextKey,
} from "@jovi/shared";
import type { JobRowProps } from "@jovi/ui";
import { t } from "../../i18n";
import { commas, moneyText, timeText } from "../job-words";

export type RowLook = Pick<JobRowProps, "title" | "line" | "lineColor" | "end">;

interface Said {
  timeZone: string;
  /** Who does it, in a list of everyone's jobs; null: a tech's own list, where the place says more. */
  tech: string | null;
  /** Its day, when the group's title doesn't say it. */
  day: string | null;
  /** Why it needs a look, in the words of the row before the new look; null: nothing. */
  why: { text: string; color: StepColor | undefined } | null;
  /** "Originally Dec 13" of a moved job (B627). */
  moved: string | null;
}

const workOf = ({ customerName, jobType }: JobListItem) => (customerName ? jobType.name : null);

/** "9:00 AM", or the money of a done job; a file's job has no time of day. */
function topOf(job: JobListItem, { timeZone, day }: Said): string | null {
  if (job.status === "done" && job.amountCents !== null) {
    return moneyText(job.amountCents + (job.taxCents ?? 0));
  }
  return commas([day, job.imported ? null : timeText(job.start, timeZone)]) || null;
}

/** The step's word in its color; a canceled job is at no step. */
function underOf({
  status,
}: JobListItem): Pick<NonNullable<RowLook["end"]>, "under" | "underColor"> {
  const step = jobStep({ status, offeredTo: 0 });
  return step
    ? { under: t(stepTextKey(step)), underColor: STEP_LOOK[step].color }
    : { under: t("status.canceled") };
}

export function rowLook(job: JobListItem | JobsTableRow, said: Said): RowLook {
  const { tech, day, why, moved, timeZone } = said;
  const title = job.customerName ?? job.jobType.name;
  if (why) return { title, line: commas([workOf(job), why.text]), lineColor: why.color };
  const isDone = job.status === "done";
  const top = topOf(job, said);
  return {
    title,
    line: commas([
      workOf(job),
      tech ?? (job.address ? shortAddress(job.address) : null),
      // At the end stands the money, so its time is here.
      isDone && !job.imported ? commas([day, timeText(job.start, timeZone)]) : null,
      moved,
    ]),
    end: { ...(top && { top }), ...underOf(job) },
  };
}

/** A title has the color of what it holds: orange needs you, teal is now, green is done, red is not paid, blue comes. */
export const GROUP_COLORS = {
  needs_you: "needsTech",
  now: "arrived",
  to_do: "accepted",
  done: "done",
  ahead: "accepted",
  behind: "done",
  unpaid: "late",
} as const satisfies Record<string, StepColor>;
