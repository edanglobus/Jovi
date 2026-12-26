// The head of the job panel in words (B374): who it is, and the line under it. Spec: agent-os/specs/2026-12-23-0011-web-side-panel-job
import { isJobOpen, type JobDetail, type JobListItem } from "@jovi/shared";
import { t } from "../../i18n";
import { dayTime, jobTechName, monthDay } from "./jobs";

const HOUR = 60;

/** "about 1 hr", "about 45 min", "about 1 hr 30 min" */
function aboutLength(minutes: number): string {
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

/** What the head needs of the details; null while they load or failed: the row's words show. */
export type HeadDetail = Pick<JobDetail, "customer" | "durationMinutes"> | null;

const customerName = (job: Pick<JobListItem, "customerName">, detail: HeadDetail) =>
  detail ? (detail.customer?.name ?? null) : job.customerName;

/** The customer, or the job type when there is no name (or no `customer.view`). */
export const panelTitle = (
  job: Pick<JobListItem, "customerName" | "jobType">,
  detail: HeadDetail,
): string => customerName(job, detail) ?? job.jobType.name;

/** "Closed on Dec 24 · Originally scheduled for Dec 27" when it was done early (B627), else its start. */
const whenFact = ({ start, plannedStart }: JobListItem, timeZone: string, now: Date): string =>
  plannedStart
    ? t("jobs.panel.closedEarly", {
        closed: monthDay(start, timeZone),
        planned: monthDay(plannedStart, timeZone),
      })
    : dayTime(start, timeZone, now);

/**
 * "Car key · Today, 3:00 PM · about 1 hr · Dani Reyes"; the length only while the job is open.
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
    detail && isJobOpen(job.status) ? aboutLength(detail.durationMinutes) : null,
    jobTechName(job),
  ]
    .filter((part) => part !== null)
    .join(" · ");
}
