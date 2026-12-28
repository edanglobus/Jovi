// The step line of a job's page (B902, B903): which steps are passed, when, and what a screen reader hears.
import { type JobStatus, type JobTimelineEntry, STEP_LOOK } from "@jovi/shared";
import type { StepLineProps } from "@jovi/ui";
import { t } from "../../i18n";
import { shortTime } from "../job-time";
import { dayText, timeText } from "../job-words";
import { isSameDay, type Zone } from "./when";

const LINE = ["accepted", "on_the_way", "arrived", "done"] as const;
type LineStatus = (typeof LINE)[number];

/** When the job came to a step. */
export interface StepTime {
  to: JobStatus;
  at: string;
}

const isOnLine = (status: JobStatus): status is LineStatus =>
  (LINE as readonly JobStatus[]).includes(status);

/** The times of whoever has the job now: a job that moved or came back starts again. */
export function stepTimes(timeline: readonly JobTimelineEntry[]): StepTime[] {
  let times: StepTime[] = [];
  for (const { toStatus: to, at } of timeline) {
    if (!isOnLine(to) || to === "accepted") times = [];
    if (isOnLine(to)) times = [...times.filter((one) => one.to !== to), { to, at }];
  }
  return times;
}

function spoken(status: LineStatus, at: string | undefined, zone: Zone): string {
  const step = t(`status.${status}`);
  let now: string = step;
  if (at !== undefined) {
    now = isSameDay(at, zone)
      ? t("jobPage.line.at", { step, time: timeText(at, zone.timeZone) })
      : t("jobPage.line.on", { step, day: dayText(at, zone.timeZone) });
  }
  const next = LINE[LINE.indexOf(status) + 1];
  return next ? t("jobPage.line.next", { now, next: t(`status.${next}`) }) : now;
}

/** Null for a job nobody has, and for a canceled one. */
export function jobLine(
  status: JobStatus,
  times: readonly StepTime[],
  zone: Zone,
): StepLineProps | null {
  if (!isOnLine(status)) return null;
  const at = (step: LineStatus) => times.find(({ to }) => to === step)?.at;
  const timeOf = (when: string) =>
    isSameDay(when, zone) ? shortTime(new Date(when), zone.timeZone) : dayText(when, zone.timeZone);
  return {
    label: spoken(status, at(status), zone),
    passed: LINE.indexOf(status) + 1,
    steps: LINE.map((step) => {
      const when = at(step);
      return {
        label: t(`status.${step}`),
        color: STEP_LOOK[step].color,
        time: when === undefined ? undefined : timeOf(when),
      };
    }),
  };
}
