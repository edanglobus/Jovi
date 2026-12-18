// The job drawer's detail lines (B157): the contact line and the timeline, in words.
import type { JobContact, JobDetail } from "@jovi/shared";
import { t } from "../../i18n";
import { phoneText } from "../ui";
import { shortDateTime } from "./jobs";

/** "John Reed · (347) 555-0190", or the phone alone when no name is saved. */
export const contactLine = ({ name, phone }: JobContact): string =>
  name ? t("jobs.detail.contact", { name, phone: phoneText(phone) }) : phoneText(phone);

export type TimelineLine = { key: string; text: string; time: string };

/** What one status change reads: created, back to Unassigned, or the new status, then who. */
function changeText(job: JobDetail, change: JobDetail["timeline"][number]): string {
  const by = change.byName;
  if (change.fromStatus === null) {
    const created = by ? t("jobs.detail.createdBy", { name: by }) : t("jobs.detail.created");
    return job.leadSource
      ? t("jobs.detail.withSource", {
          line: created,
          source: t(`jobs.detail.source.${job.leadSource}`),
        })
      : created;
  }
  const what = change.toStatus === "new" ? t("jobs.detail.back") : t(`status.${change.toStatus}`);
  return by ? t("jobs.detail.by", { what, name: by }) : what;
}

/** One line per status change, oldest first, with its time in the business time zone. */
export const timelineLines = (job: JobDetail, timeZone: string): TimelineLine[] =>
  job.timeline.map((change, i) => ({
    key: `${i}-${change.at}`,
    text: changeText(job, change),
    time: shortDateTime(change.at, timeZone),
  }));
