// The words of a job's page (B902), on the phone's translator. What they say is `job-page.ts` of @jovi/shared,
// the same on the web (B905).
import {
  isJobPageToday,
  type JobPageZone,
  type JobStatus,
  type JobStepTime,
  type JobTimelineEntry,
  jobHistoryEvents,
  jobStepTimes,
  jobTimeOrDay,
  jobWhenText,
  jobLine as sharedLine,
} from "@jovi/shared";
import type { HistoryEvent, StepLineProps } from "@jovi/ui";
import { t } from "../../i18n";

export type Zone = JobPageZone;
export type StepTime = JobStepTime;
export const isSameDay = isJobPageToday;
export const timeOrDay = jobTimeOrDay;
export const stepTimes = jobStepTimes;

/** "Today, 2:10 PM", "Tomorrow, 2:10 PM", "Thu, Dec 31, 2:10 PM". */
export const whenWords = (at: string, zone: Zone): string => jobWhenText(at, zone, t);

/** Null for a job nobody has, and for a canceled one. */
export const jobLine = (
  status: JobStatus,
  times: readonly StepTime[],
  zone: Zone,
): StepLineProps | null => sharedLine(status, times, zone, t);

/** `techName`: who has the job now. */
export const historyEvents = (
  timeline: JobTimelineEntry[],
  techName: string | null,
  zone: Zone,
): HistoryEvent[] => jobHistoryEvents({ timeline, techName }, zone, t);
