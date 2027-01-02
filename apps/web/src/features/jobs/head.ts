// The head of the job panel in words (B374): who it is, and the line under it. Spec: agent-os/specs/2026-12-23-0011-web-side-panel-job
import {
  businessClock,
  isJobOpen,
  type JobDetail,
  type JobListItem,
  jobsDayText,
  saidLength,
} from "@jovi/shared";
import { t } from "../../i18n";
import { dayTime, jobTechName, monthDay, shortDateTime } from "./jobs";

const HOUR = 60;

/** "about 1 hr", "about 45 min", "about 1 hr 30 min"; null while nobody set a length (B1024). */
export function aboutLength(job: LengthOf): string | null {
  const minutes = saidLength(job.durationMinutes, job.jobType.durationMinutes);
  if (minutes === null) return null;
  const hours = Math.floor(minutes / HOUR);
  const rest = minutes % HOUR;
  const length =
    hours === 0
      ? t("calendar.assign.minutes", { minutes: rest })
      : rest === 0
        ? t("jobs.panel.hours", { hours })
        : t("calendar.assign.hoursMinutes", { hours, minutes: rest });
  return t("jobs.panel.about", { length });
}

/** A job with its own length and the usual one of its type. */
type LengthOf = { durationMinutes: number; jobType: { durationMinutes: number } };

/** What the head needs of the details; null while they load or failed: the row's words show. */
export type HeadDetail = (Pick<JobDetail, "customer" | "imported"> & LengthOf) | null;

const customerName = (job: Pick<JobListItem, "customerName">, detail: HeadDetail) =>
  detail ? (detail.customer?.name ?? detail.imported?.customerName ?? null) : job.customerName;

/** The customer, or the job type when there is no name (or no `customer.view`). */
export const panelTitle = (
  job: Pick<JobListItem, "customerName" | "jobType">,
  detail: HeadDetail,
): string => customerName(job, detail) ?? job.jobType.name;

/** The start; only the day of an imported job, whose file has no time (B856). */
const startFact = ({ start, imported }: JobListItem, timeZone: string, now: Date): string =>
  imported
    ? jobsDayText(businessClock(new Date(start), timeZone).day, businessClock(now, timeZone).day)
    : dayTime(start, timeZone, now);

/** "Closed Dec 24, 4:00 PM, Originally scheduled for Dec 27" when done on another day (B627), else its start. */
const whenFact = (job: JobListItem, timeZone: string, now: Date): string =>
  job.plannedStart
    ? t("jobs.panel.closedEarly", {
        closed: shortDateTime(job.start, timeZone),
        planned: monthDay(job.plannedStart, timeZone),
      })
    : startFact(job, timeZone, now);

/**
 * "Car key, Today, 3:00 PM, about 1 hr, Dani Reyes"; the length only while the job is open and when somebody set it.
 * `otherBusiness`: the name of a business that isn't the page's, said first (B708).
 */
export function panelFacts(
  job: JobListItem,
  detail: HeadDetail,
  timeZone: string,
  now: Date,
  otherBusiness: string | null = null,
): string {
  return [
    otherBusiness,
    customerName(job, detail) === null ? null : job.jobType.name,
    whenFact(job, timeZone, now),
    detail && isJobOpen(job.status) ? aboutLength(detail) : null,
    jobTechName(job),
  ]
    .filter((part) => part !== null)
    .join(", ");
}
