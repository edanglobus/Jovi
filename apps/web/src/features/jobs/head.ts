// The head of the job panel in words (B374): who it is, the line under it, and the links to call,
// text and find them. Spec: agent-os/specs/2026-12-23-0011-web-side-panel-job
import { callUrl, isJobOpen, type JobDetail, type JobListItem } from "@jovi/shared";
import type { IconName } from "@jovi/ui/web";
import { t } from "../../i18n";
import { dayTime, jobTechName } from "./jobs";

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

/** "Car key · Today, 3:00 PM · about 1 hr · Dani Reyes"; the length only while the job is open. */
export function panelFacts(
  job: JobListItem,
  detail: HeadDetail,
  timeZone: string,
  now: Date,
): string {
  return [
    customerName(job, detail) === null ? null : job.jobType.name,
    dayTime(job.start, timeZone, now),
    detail && isJobOpen(job.status) ? aboutLength(detail.durationMinutes) : null,
    jobTechName(job),
  ]
    .filter((part) => part !== null)
    .join(" · ");
}

export type PanelLink = { label: string; href: string; icon: IconName; newTab?: boolean };

/** Call, Text and Map, each only when the customer has what it needs. */
export function panelLinks(customer: JobDetail["customer"]): PanelLink[] {
  if (!customer) return [];
  const { phone, address } = customer;
  return [
    ...(phone
      ? ([
          { label: t("jobs.panel.call"), href: callUrl(phone), icon: "phone" },
          { label: t("jobs.panel.text"), href: `sms:${phone}`, icon: "message" },
        ] as const)
      : []),
    ...(address
      ? ([
          {
            label: t("jobs.panel.map"),
            href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`,
            icon: "map",
            newTab: true,
          },
        ] as const)
      : []),
  ];
}
