// The job panel's detail lines (B157): the custom field values (B370) and the history, in words. B255: an
// offered job names its open offers and ends with a grey "Waiting for accept".
import { addedByTech, type CustomFieldList, type JobDetail } from "@jovi/shared";
import { t } from "../../i18n";
import { dayTime, shortDateTime, timeOrDay } from "./jobs";
import { offeredToText } from "./offers";

/** Yes or No, a number as plain digits (a car year is "2008", never "2,008"), text as saved. */
export function customFieldText(value: CustomFieldList[number]["value"]): string {
  if (typeof value === "boolean") return value ? t("newJob.yes") : t("newJob.no");
  return String(value);
}

/** "Dani Reyes · Today, 2:10 PM" on a job a tech added (B438), else null. */
export function addedByText(job: JobDetail, timeZone: string, now: Date): string | null {
  const added = addedByTech(job.timeline);
  if (added === null) return null;
  return t("jobs.panel.addedLine", {
    name: added.name || t("jobs.panel.aTech"),
    when: dayTime(added.at, timeZone, now),
  });
}

export type TimelineLine = {
  key: string;
  text: string;
  time: string;
  /** Grey: not happened yet (B255 "Waiting for accept"). */
  muted?: boolean;
};

/** The history tells what happened, so new and offered are not the one status word here. */
function whatChanged(to: JobDetail["status"]): string {
  if (to === "new") return t("jobs.detail.back");
  if (to === "offered") return t("jobs.detail.offered");
  return t(`status.${to}`);
}

/** What one status change reads: created, needs a tech again, offered, or the status word, then who. */
function changeText(job: JobDetail, change: JobDetail["timeline"][number]): string {
  const by = change.byName;
  if (change.fromStatus === null) {
    if (addedByTech(job.timeline)) {
      return by ? t("jobs.detail.addedBy", { name: by }) : t("jobs.detail.addedByTech");
    }
    return by ? t("jobs.detail.createdBy", { name: by }) : t("jobs.detail.created");
  }
  const what = whatChanged(change.toStatus);
  return by ? t("jobs.detail.by", { what, name: by }) : what;
}

/** One line per status change, oldest first, with its time in the business time zone. While
 * the job is offered, its newest offered line names the open offers, then "Waiting for accept". */
export function timelineLines(
  job: JobDetail,
  timeZone: string,
  timeText: (at: string, timeZone: string) => string = shortDateTime,
): TimelineLine[] {
  const offered = job.status === "offered";
  const named = offered ? offeredToText(job.openOffers) : null;
  const newestOffer = job.timeline.findLastIndex((change) => change.toStatus === "offered");
  const lines: TimelineLine[] = job.timeline.map((change, i) => ({
    key: `${i}-${change.at}`,
    text: named !== null && i === newestOffer ? named : changeText(job, change),
    time: timeText(change.at, timeZone),
  }));
  if (!offered) return lines;
  return [
    ...lines,
    { key: "waiting", text: t("jobs.offers.waiting"), time: t("jobs.offers.noTime"), muted: true },
  ];
}

/** The panel's History (B374): newest first; a change of today shows only its time. */
export const historyLines = (job: JobDetail, timeZone: string, now: Date): TimelineLine[] =>
  timelineLines(job, timeZone, (at) => timeOrDay(at, timeZone, now)).reverse();
