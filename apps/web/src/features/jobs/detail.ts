// The job drawer's detail lines (B157): the custom field values (B370) and the timeline, in words. B255: an
// offered job names its open offers and ends with a grey "Waiting for accept".
import type { CustomFieldList, JobDetail } from "@jovi/shared";
import { t } from "../../i18n";
import { shortDateTime } from "./jobs";
import { offeredToText } from "./offers";

/** Yes or No, a number as plain digits (a car year is "2008", never "2,008"), text as saved. */
export function customFieldText(value: CustomFieldList[number]["value"]): string {
  if (typeof value === "boolean") return value ? t("newJob.yes") : t("newJob.no");
  return String(value);
}

export type TimelineLine = {
  key: string;
  text: string;
  time: string;
  /** Grey: not happened yet (B255 "Waiting for accept"). */
  muted?: boolean;
};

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

/** One line per status change, oldest first, with its time in the business time zone. While
 * the job is offered, its newest offered line names the open offers, then "Waiting for accept". */
export function timelineLines(job: JobDetail, timeZone: string): TimelineLine[] {
  const offered = job.status === "offered";
  const named = offered ? offeredToText(job.openOffers) : null;
  const newestOffer = job.timeline.findLastIndex((change) => change.toStatus === "offered");
  const lines: TimelineLine[] = job.timeline.map((change, i) => ({
    key: `${i}-${change.at}`,
    text: named !== null && i === newestOffer ? named : changeText(job, change),
    time: shortDateTime(change.at, timeZone),
  }));
  if (!offered) return lines;
  return [
    ...lines,
    { key: "waiting", text: t("jobs.offers.waiting"), time: t("jobs.offers.noTime"), muted: true },
  ];
}
