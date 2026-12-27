// The line under the title of a push about a job, shown on a locked phone (B886). Never the customer,
// the street or an amount. Spec: agent-os/specs/2026-12-27-2050-notice-facts
import { formatDate, formatTime } from "@jovi/shared";
import type { JobFacts } from "./ports";

/** "Rekey · Austin · Dec 28, 4:00 PM · Urgent · Dana"; missing parts are skipped. */
export function jobPushText(job: JobFacts): { body: string } {
  const inZone = { locale: "en-US", timeZone: job.timeZone };
  const when =
    job.scheduledAt &&
    `${formatDate(job.scheduledAt, { ...inZone, show: "monthDay" })}, ${formatTime(job.scheduledAt, inZone)}`;
  const parts = [job.jobType, job.area, when, job.urgent ? "Urgent" : null, job.techFirstName];
  return { body: parts.filter((part) => part).join(" · ") };
}
