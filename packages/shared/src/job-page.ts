// A job's page in both apps (B902, B905): its words, the step line, History, and the words of a time. Each
// app draws them and gives its own translator.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (The job page)

import { addDays, businessClock } from "./calendar/calendar";
import { DEFAULT_LOCALE } from "./constants/locales";
import type { JobDetail, JobStatus, JobTimelineEntry } from "./contract/jobs";
import type { DayTextKey } from "./day-card";
import { firstNameOf } from "./first-name";
import { formatDate, formatDay, formatTime } from "./format/date";
import type { TextEntry, TextParams } from "./i18n/translator";
import { STEP_LOOK, type StepColor } from "./job-steps";
import type { statusTexts } from "./status-words";

/** Both apps spread these into their `en.ts`. */
export const jobPageTexts = {
  "jobPage.tabs": "What to show",
  "jobPage.tab.job": "Job",
  "jobPage.tab.money": "Money",
  "jobPage.tab.parts": "Parts, photos",
  "jobPage.tab.history": "History",
  "jobPage.photos": "Photos",
  "jobPage.message": "Message",
  "jobPage.edit": "Edit",
  "jobPage.line.at": "{step} at {time}",
  "jobPage.line.on": "{step} on {day}",
  "jobPage.line.next": "{now}. Next: {next}",
  "jobPage.history.added": "{name} added the job",
  "jobPage.history.addedNoName": "The job was added",
  "jobPage.history.sent": "Offered to techs",
  "jobPage.history.saidYes": "{name} said yes",
  "jobPage.history.gave": "{name} gave it to {tech}",
  "jobPage.history.accepted": "Accepted, {name}",
  "jobPage.history.on_the_way": "{name} is on the way",
  "jobPage.history.arrived": "{name} arrived",
  "jobPage.history.done": "{name} closed the job",
  "jobPage.history.canceled": "{name} canceled the job",
  "jobPage.job": "Job",
  "jobPage.time": "Time",
  "jobPage.tech": "Tech",
  "jobPage.who": "Who",
  "jobPage.price": "Price told",
  "jobPage.noPrice": "No price yet",
  "jobPage.before": "Before you go in",
  "jobPage.noNote": "No note yet",
  // Where the customer came from (B1050).
  "jobPage.source.none": "Not filled in",
  "jobPage.source.add": "Add",
  "jobPage.source.edit": "Edit",
  "jobPage.source.done": "Done",
  "jobPage.source.failed": "Not saved. Try again.",
  "jobPage.add": "Add",
  "jobPage.addNote": "Add a note",
  "jobPage.editNote": "Edit the note",
  "jobPage.nobody": "Nobody has this job yet",
  "jobPage.whoCan": "Who can take it",
  "jobPage.give": "Give",
  "jobPage.giveTo": "Give it to {name}",
  "jobPage.take": "Take",
  "jobPage.me": "I'll take it",
  "jobPage.takeIt": "Take it yourself",
  "jobPage.firstFree": "Free first",
  "jobPage.call": "Call {name}",
  "jobPage.callTech": "Call the tech",
  "jobPage.toBusiness": "Goes to the business",
  "jobPage.parts": "Parts",
  "jobPage.partsLater": "No parts yet. The tech adds them when closing the job.",
  "jobPage.partsLaterOwn": "No parts yet. You add them when closing the job.",
  "jobPage.partsNotPaid": "The parts show here when the job is marked paid.",
  "jobPage.noParts": "No parts on this job.",
  "jobPage.noPhoto": "No photo on this job.",
  "jobPage.photosLater": "No photos yet. The tech can add one when closing the job.",
  "jobPage.photosLaterOwn": "No photos yet. You can add one when closing the job.",
  "jobPage.todayAt": "today, {time}",
  "jobPage.notPaid": "Not paid",
  "jobPage.closed": "Closed {when}",
  "jobPage.closedBy": "Closed {when}, by {name}",
  "jobPage.canceled": "Canceled {when}",
  "jobPage.canceledBy": "Canceled {when}, by {name}",
  "jobPage.why": "Why",
  "jobPage.keeps": "{name} keeps {percent}%",
  "jobPage.keepsOnly": "{name} keeps {percent}%, this job only",
  "jobPage.techKeeps": "The tech keeps {percent}%",
  "jobPage.techKeepsOnly": "The tech keeps {percent}%, this job only",
  "jobPage.partsCost": "Parts",
  "jobPage.yourShareWould": "Your share would be",
  "jobPage.shareLater": "Your share shows here once the job has a price.",
  "jobPage.changeShare": "Change what the tech keeps",
  "jobPage.history.back": "Needs a tech again",
  // A closed job with a service fee or a part with a price of its own (B1010).
  "jobPage.paid.fee": "Service fee",
  "jobPage.paid.tax": "Tax {rate}",
  "jobPage.paid.by": "{name} paid, {method}",
  "jobPage.paid.byCustomer": "Customer paid, {method}",
  "jobPage.paid.cash": "cash",
  "jobPage.paid.card": "card",
  "jobPage.paid.check": "check",
  "jobPage.paid.zelle": "Zelle",
  "jobPage.paid.venmo": "Venmo",
  "jobPage.split.title": "How it splits",
  "jobPage.split.theTech": "the tech",
  "jobPage.split.cost": "{part} cost, back to {name}",
  "jobPage.split.share": "{name}'s share ({percent}%)",
  "jobPage.split.techShare": "Tech's share ({percent}%)",
  "jobPage.split.yours": "Your share ({percent}%)",
  "jobPage.split.yoursAndTax": "Your share ({percent}%), and the tax",
  "jobPage.split.keep": "You keep",
  "jobPage.split.keepAndTax": "You keep, with the tax",
  "jobPage.split.more": "{part} sold for {amount} more than it cost.",
  "jobPage.split.less": "{part} sold for {amount} less than it cost.",
  "jobPage.split.moreAll": "The parts sold for {amount} more than they cost.",
  "jobPage.split.lessAll": "The parts sold for {amount} less than they cost.",
  "jobPage.split.splitToo": "{said} That is split too.",
} satisfies Record<string, TextEntry>;

/** Each app's own translator. */
export type JobPageT = (
  key: keyof typeof jobPageTexts | DayTextKey | keyof typeof statusTexts,
  params?: TextParams,
) => string;

export interface JobPageZone {
  /** IANA zone of the business. */
  timeZone: string;
  /** What "today" is: now, or the day a job was closed. */
  now: Date;
}

const dayOf = (at: string | Date, timeZone: string) => businessClock(new Date(at), timeZone).day;
const timeText = (at: string, timeZone: string) =>
  formatTime(at, { locale: DEFAULT_LOCALE, timeZone });
const dayText = (at: string, timeZone: string) =>
  formatDate(at, { locale: DEFAULT_LOCALE, timeZone, show: "monthDay" });

export const isJobPageToday = (at: string, { now, timeZone }: JobPageZone): boolean =>
  dayOf(at, timeZone) === dayOf(now, timeZone);

/** "Today, 2:10 PM", "Tomorrow, 2:10 PM", "Thu, Dec 31, 2:10 PM". */
export function jobWhenText(at: string, zone: JobPageZone, t: JobPageT): string {
  const { now, timeZone } = zone;
  const day = dayOf(at, timeZone);
  const today = dayOf(now, timeZone);
  const words =
    day === today
      ? t("day.title")
      : day === addDays(today, 1)
        ? t("day.tomorrow")
        : formatDay(day, DEFAULT_LOCALE);
  return `${words}, ${timeText(at, timeZone)}`;
}

/** "2:10 PM", with its day when that is not today. */
export const jobTimeOrDay = (at: string, zone: JobPageZone): string => {
  const time = timeText(at, zone.timeZone);
  return isJobPageToday(at, zone) ? time : `${dayText(at, zone.timeZone)}, ${time}`;
};

const closeOf = ({ timeline }: Pick<JobDetail, "timeline">) =>
  timeline.findLast(({ toStatus }) => toStatus === "done" || toStatus === "canceled");

/** The day it closed is a closed job's "today": its steps show times, and only another day is named. */
export const closedJobZone = (
  job: Pick<JobDetail, "timeline" | "createdAt">,
  timeZone: string,
): JobPageZone => ({ timeZone, now: new Date(closeOf(job)?.at ?? job.createdAt) });

/** "Closed today, 3:40 PM, by Dana"; "Canceled today, 3:40 PM, by Sam". */
export function closedJobLine(
  job: Pick<JobDetail, "timeline"> & Partial<Pick<JobDetail, "notPaid" | "status">>,
  zone: JobPageZone,
  t: JobPageT,
): string {
  // Done, and the customer pays later (B933): said first, on every tab.
  return job.notPaid
    ? lowerStart(t("jobPage.notPaid"), closeLine(job, zone, t))
    : closeLine(job, zone, t);
}

/** "Not paid, closed today": the second part goes on, so it has no capital. */
const lowerStart = (first: string, then: string) =>
  `${first}, ${then.charAt(0).toLowerCase()}${then.slice(1)}`;

function closeLine(
  job: Pick<JobDetail, "timeline"> & Partial<Pick<JobDetail, "status">>,
  zone: JobPageZone,
  t: JobPageT,
): string {
  const close = closeOf(job);
  if (!close) return t(job.status === "canceled" ? "status.canceled" : "status.done");
  const when = isJobPageToday(close.at, zone)
    ? t("jobPage.todayAt", { time: timeText(close.at, zone.timeZone) })
    : jobWhenText(close.at, zone, t);
  const end = close.toStatus === "canceled" ? "canceled" : "closed";
  return close.byName
    ? t(`jobPage.${end}By`, { when, name: close.byName })
    : t(`jobPage.${end}`, { when });
}

const LINE = ["accepted", "on_the_way", "arrived", "done"] as const;
type LineStatus = (typeof LINE)[number];

/** When the job came to a step. */
export interface JobStepTime {
  to: JobStatus;
  at: string;
}

const isOnLine = (status: JobStatus): status is LineStatus =>
  (LINE as readonly JobStatus[]).includes(status);

/** The times of whoever has the job now: a job that moved or came back starts again. */
export function jobStepTimes(timeline: readonly JobTimelineEntry[]): JobStepTime[] {
  let times: JobStepTime[] = [];
  for (const { toStatus: to, at } of timeline) {
    if (!isOnLine(to) || to === "accepted") times = [];
    if (isOnLine(to)) times = [...times.filter((one) => one.to !== to), { to, at }];
  }
  return times;
}

function spoken(status: LineStatus, at: string | undefined, zone: JobPageZone, t: JobPageT) {
  const step = t(`status.${status}`);
  let now = step;
  if (at !== undefined) {
    now = isJobPageToday(at, zone)
      ? t("jobPage.line.at", { step, time: timeText(at, zone.timeZone) })
      : t("jobPage.line.on", { step, day: dayText(at, zone.timeZone) });
  }
  const next = LINE[LINE.indexOf(status) + 1];
  return next ? t("jobPage.line.next", { now, next: t(`status.${next}`) }) : now;
}

/** What a StepLine draws. */
export interface JobStepLine {
  label: string;
  passed: number;
  steps: { label: string; color: StepColor; time: string | undefined }[];
}

/** Null for a job nobody has, and for a canceled one. */
export function jobLine(
  status: JobStatus,
  times: readonly JobStepTime[],
  zone: JobPageZone,
  t: JobPageT,
): JobStepLine | null {
  if (!isOnLine(status)) return null;
  const at = (step: LineStatus) => times.find(({ to }) => to === step)?.at;
  const timeOf = (when: string) =>
    isJobPageToday(when, zone)
      ? (timeText(when, zone.timeZone).split(" ")[0] ?? "")
      : dayText(when, zone.timeZone);
  return {
    label: spoken(status, at(status), zone, t),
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

const COLORS: Record<JobTimelineEntry["toStatus"], StepColor> = {
  new: STEP_LOOK.needs_tech.color,
  offered: STEP_LOOK.offered.color,
  accepted: STEP_LOOK.accepted.color,
  on_the_way: STEP_LOOK.on_the_way.color,
  arrived: STEP_LOOK.arrived.color,
  done: STEP_LOOK.done.color,
  canceled: STEP_LOOK.late.color,
};

/** Who accepted is who pressed: the tech, or the person in the office who gave it to them. */
function accepted(byName: string | null, techName: string | null, isLast: boolean, t: JobPageT) {
  const name = firstNameOf(byName);
  if (!name) return t("status.accepted");
  if (byName === techName) return t("jobPage.history.saidYes", { name });
  const tech = firstNameOf(techName);
  return isLast && tech
    ? t("jobPage.history.gave", { name, tech })
    : t("jobPage.history.accepted", { name });
}

function titleOf(entry: JobTimelineEntry, techName: string | null, isLast: boolean, t: JobPageT) {
  const { fromStatus, toStatus, byName } = entry;
  const name = firstNameOf(byName);
  if (fromStatus === null) {
    return name ? t("jobPage.history.added", { name }) : t("jobPage.history.addedNoName");
  }
  switch (toStatus) {
    case "new":
      return t("jobPage.history.back");
    case "offered":
      return t("jobPage.history.sent");
    case "accepted":
      return accepted(byName, techName, isLast, t);
    default:
      return name ? t(`jobPage.history.${toStatus}`, { name }) : t(`status.${toStatus}`);
  }
}

/** One line of a job's History. */
export interface JobPageEvent {
  key: string;
  title: string;
  time: string;
  color: StepColor;
}

/** What happened, newest first, in a sentence with who did it. A person who left has no name (the API gives
 * none), so the step says it alone. `techName`: who has the job now. */
export function jobHistoryEvents(
  { timeline, techName }: Pick<JobDetail, "timeline" | "techName">,
  zone: JobPageZone,
  t: JobPageT,
): JobPageEvent[] {
  const last = timeline.findLastIndex(({ toStatus }) => toStatus === "accepted");
  return timeline
    .map((entry, index) => ({
      key: `${index}`,
      title: titleOf(entry, techName, index === last, t),
      time: jobTimeOrDay(entry.at, zone),
      color: entry.fromStatus === null ? COLORS.new : COLORS[entry.toStatus],
    }))
    .reverse();
}
