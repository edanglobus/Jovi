// The words of the owner's day that both apps say (B899, B904), and what the blue card says: the one thing
// that matters most now (`ownerDay`), in words. Each app draws it and does what its button says.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the owner)

import { addDays, businessClock } from "./calendar/calendar";
import { DEFAULT_LOCALE } from "./constants/locales";
import type { Board, BoardJob } from "./contract/jobs";
import { firstNameOf } from "./first-name";
import { formatDate, formatDay, formatTime } from "./format/date";
import { shortAddress } from "./format/short-address";
import type { TextEntry, TextParams } from "./i18n/translator";
import { formatMoney } from "./money";
import type { DayJob, OwnerDay } from "./owner-day";

/** Both apps spread these into their `en.ts`. */
export const dayTexts = {
  "day.title": "Today",
  "day.progress": { one: "{done} of {count} job done", other: "{done} of {count} jobs done" },
  "day.late": "{name} is {time} late",
  "day.lateYou": "You're {time} late",
  "day.call": "Call",
  "day.open": "Open",
  "day.morning": "Good morning",
  "day.morningName": "Good morning, {name}",
  "day.morningJobs": { one: "{count} job today", other: "{count} jobs today" },
  "day.morningNeed": {
    one: "{jobs}, {count} still needs a tech",
    other: "{jobs}, {count} still need a tech",
  },
  "day.need": { one: "{count} job needs a tech", other: "{count} jobs need a tech" },
  "day.notTaken": { one: "{count} job isn't taken yet", other: "{count} jobs aren't taken yet" },
  "day.needAt": { one: "It is {when}", other: "The first is {when}" },
  "day.needWaits": { one: "It has waited {time}", other: "The first has waited {time}" },
  "day.when.today": "at {time}",
  "day.when.day": "on {day} at {time}",
  "day.ownAt": "You're at {place}",
  "day.ownAtName": "You're at {name}'s",
  "day.ownOnTheWay": "You're on the way to {place}",
  "day.ownNext": "Your job is {when}",
  "day.ownNow": "Your job is waiting for you",
  "day.calm": "Nothing needs you now",
  /** A question or a balance still waits under it. */
  "day.calmJobs": "No job needs you now",
  "day.next": "Next is {name} {when}",
  "day.nextNow": "Next is {name}",
  "day.underWay": { one: "{count} job is under way", other: "{count} jobs are under way" },
  "day.allDone": {
    one: "{count} job done, {amount} in all",
    other: "{count} jobs done, {amount} in all",
  },
  "day.none": "No jobs today",
  "day.tiles": "Show only",
  "day.tile.needsTech": "Needs a tech",
  "day.tile.notTaken": "Not taken",
  "day.tile.underWay": "Under way",
  "day.tile.comingUp": "Coming up",
  "day.tile.done": "Done",
  "day.tile.spoken": { one: "{label}, {count} job", other: "{label}, {count} jobs" },
  /** Under a count of 0 that is pressed (B1003). */
  "day.tile.empty.needsTech": "No job needs a tech",
  "day.tile.emptyLine.needsTech": "New jobs stay here until you pick who goes.",
  "day.tile.empty.notTaken": "No job waits for an answer",
  "day.tile.emptyLine.notTaken": "Jobs you send stay here until a tech takes them.",
  "day.tile.empty.underWay": "No job is under way",
  "day.tile.emptyLine.underWay": "A job comes here once its tech is on the way.",
  "day.tile.empty.comingUp": "No jobs coming up today",
  "day.tile.emptyLine.comingUp": "New ones can still come in.",
  "day.tile.empty.done": "No jobs done yet",
  "day.tile.emptyLine.done": "Closed jobs come here, with what they cost.",
  "day.money.booked": "Booked",
  "day.money.paid": "Paid so far",
  "day.money.left": "Left for you",
  /** Short: it takes the place of "Left for you" in a third of a phone's width. */
  "day.money.leftWithTax": "Left, with tax",
  "day.money.seeWithTax": "See it with tax",
  "day.money.seeWithoutTax": "See it without tax",
  "day.notTakenYet": "Not taken yet",
  "day.take": "Take it",
  "day.you": "You",
  /** Edan's words (B964): on a job, in place of a tech's name. An owner is no tech with a share. */
  "day.ownedByYou": "Owned by you",
  "day.myJobs": "My jobs",
  "day.live": "Live now",
  "day.left": "{count} left",
  "day.sentTo": { one: "Sent to {count} tech", other: "Sent to {count} techs" },
  "day.lateRow": "{name}, {time} late",
  "day.lateBy": "{time} late",
  "day.waiting": "Waiting {time}",
  "day.urgent": "urgent",
  "day.owed": "{amount} not paid",
  "day.notPaid": "Not paid yet",
  "day.showMore": "Show {count} more",
  "day.tomorrow": "Tomorrow",
  "day.comingUp": "Coming up",
  "day.jobs": { one: "{count} job", other: "{count} jobs" },
  "day.quiet": "No jobs ahead",
  "day.quietMore": "New ones can still come in",
  "day.quietLine": "We tell you if one does before midnight.",
  "day.notClosed": { one: "{count} job not closed", other: "{count} jobs not closed" },
  "day.fromYesterday": "From yesterday",
  "day.fromDay": "From {day}",
  "day.tech.atName": "At {name}'s",
  "day.tech.at": "At {place}",
  "day.tech.onTheWay": "On the way to {place}",
  "day.tech.dueAt": "Due at {place}",
  "day.tech.nextAt": "Next at {time}",
  "day.tech.freeNow": "Free now",
  "day.tech.freeFrom": "Free from {time}",
  "day.tech.freeShort": "Free {time}",
  "day.tech.busy": "Busy now",
  "day.tech.off": "Not taking jobs",
  "day.tech.offThrough": "Off through {day}",
  "day.tech.lateTo": "{time} late to {name}",
  "day.tech.late": "Late to {name}",
} satisfies Record<string, TextEntry>;

export type DayTextKey = keyof typeof dayTexts;

/** Each app's own translator, spans of time and names. */
export interface DayTools {
  t: (key: DayTextKey, params?: TextParams) => string;
  /** "41 min", "2 h", from this moment to now. */
  span: (since: string) => string;
  /** Null: the person was removed. */
  personName: (name: string | null) => string;
}

/** What the card's button does; an app with no way to do it shows no button. */
export type DayCardAct =
  | { kind: "open" | "assign"; job: BoardJob }
  | { kind: "call"; job: BoardJob; phone: string };

export interface DayCardWords {
  title: string;
  line?: string;
  act?: DayCardAct;
}

const commas = (parts: readonly (string | null)[]) =>
  parts.filter((part) => part !== null).join(", ");

const timeOf = (at: string, timeZone: string) =>
  formatTime(at, { locale: DEFAULT_LOCALE, timeZone });

export const dayCustomer = ({ customerName, jobType }: BoardJob): string =>
  customerName ?? jobType.name;

/** "Lockout, 18 Linden Ave"; with no customer's name the job type is the title already. */
export const dayTypeAndPlace = ({ customerName, jobType, address }: BoardJob): string | undefined =>
  commas([customerName ? jobType.name : null, address ? shortAddress(address) : null]) || undefined;

/** The first name of the job's tech. */
export const dayTech = ({ techName }: BoardJob, { personName }: Pick<DayTools, "personName">) =>
  firstNameOf(techName) || personName(techName);

/** "$185", with the cents when there are any: money is never rounded away. */
export const dayMoneyText = (cents: number): string =>
  formatMoney(cents as Parameters<typeof formatMoney>[0], DEFAULT_LOCALE, "USD", {
    trimZeroCents: true,
  });

/** "at 2:15 PM", with its day when that is not today; null with no set time. */
function whenWords(
  { scheduledAt }: BoardJob,
  { day, timeZone }: Board,
  { t }: DayTools,
): string | null {
  if (!scheduledAt) return null;
  const time = timeOf(scheduledAt, timeZone);
  if (businessClock(new Date(scheduledAt), timeZone).day === day) {
    return t("day.when.today", { time });
  }
  const date = formatDate(scheduledAt, { locale: DEFAULT_LOCALE, timeZone, show: "monthDay" });
  return t("day.when.day", { day: date, time });
}

interface CardOf {
  board: Board;
  day: OwnerDay;
  now: Date;
  /** The first name of who reads it; null while it is not known. */
  name: string | null;
  /** What to do on a day with no jobs; left out for who may not add one. */
  noJobsLine?: string | undefined;
  tools: DayTools;
}

function lateCard({ job, isMine, late }: DayJob, { board, tools }: CardOf): DayCardWords {
  const { t } = tools;
  const time = late ? tools.span(late.since) : "";
  const at = job.scheduledAt ? timeOf(job.scheduledAt, board.timeZone) : null;
  return {
    title: isMine ? t("day.lateYou", { time }) : t("day.late", { name: dayTech(job, tools), time }),
    line: commas([dayCustomer(job), at]),
    act: isMine || !late?.phone ? { kind: "open", job } : { kind: "call", job, phone: late.phone },
  };
}

function needsTechCard(jobs: DayJob[], { board, day, now, tools }: CardOf): DayCardWords {
  const { t } = tools;
  const count = jobs.length;
  const title = t(day.worksAlone ? "day.notTaken" : "day.need", { count });
  const job = jobs[0]?.job;
  if (!job) return { title };
  const when = whenWords(job, board, tools);
  const isAhead = job.scheduledAt !== null && Date.parse(job.scheduledAt) > now.getTime();
  return {
    title,
    line:
      when && isAhead
        ? t("day.needAt", { count, when })
        : t("day.needWaits", { count, time: tools.span(job.scheduledAt ?? job.since) }),
    act: { kind: "assign", job },
  };
}

function ownCard({ job, step }: DayJob, { board, tools }: CardOf): DayCardWords {
  const { t } = tools;
  const street = job.address ? shortAddress(job.address) : null;
  const act = { kind: "open", job } as const;
  if (step === "accepted") {
    const when = whenWords(job, board, tools);
    return {
      title: when ? t("day.ownNext", { when }) : t("day.ownNow"),
      line: commas([dayCustomer(job), street]),
      act,
    };
  }
  const title =
    step === "on_the_way"
      ? t("day.ownOnTheWay", { place: dayCustomer(job) })
      : job.customerName
        ? t("day.ownAtName", { name: job.customerName })
        : t("day.ownAt", { place: street ?? dayCustomer(job) });
  const line = dayTypeAndPlace(job);
  return { title, ...(line && { line }), act };
}

function morningCard(
  jobs: number,
  needTech: DayJob[],
  { day, name, tools: { t } }: CardOf,
): DayCardWords {
  const title = name ? t("day.morningName", { name }) : t("day.morning");
  const [first] = needTech;
  if (!first || day.worksAlone) return { title, line: t("day.morningJobs", { count: jobs }) };
  return {
    title,
    line: t("day.morningNeed", {
      jobs: t("day.jobs", { count: jobs }),
      count: needTech.length,
    }),
    act: { kind: "assign", job: first.job },
  };
}

/** The one thing that matters now. */
export function dayCardWords(of: CardOf): DayCardWords {
  const { board, day, noJobsLine, tools } = of;
  const { t } = tools;
  const { now } = day;
  const calm = board.needsYou.length > 0 ? "day.calmJobs" : "day.calm";
  switch (now.kind) {
    case "late":
      return lateCard(now.job, of);
    case "morning":
      return morningCard(now.jobs, now.needTech, of);
    case "needsTech":
      return needsTechCard(now.jobs, of);
    case "own":
      return ownCard(now.job, of);
    case "notClosed":
      return {
        title: t("day.notClosed", { count: now.jobs }),
        line:
          now.sinceDay === addDays(board.day, -1)
            ? t("day.fromYesterday")
            : t("day.fromDay", { day: formatDay(now.sinceDay, DEFAULT_LOCALE) }),
      };
    case "next": {
      const { job } = now.job;
      const when = whenWords(job, board, tools);
      const next = { name: dayCustomer(job) };
      return {
        title: t(calm),
        line: when ? t("day.next", { ...next, when }) : t("day.nextNow", next),
      };
    }
    case "underWay":
      return { title: t(calm), line: t("day.underWay", { count: now.jobs }) };
    case "allDone":
      return {
        title: t("day.quiet"),
        line: t("day.allDone", {
          count: now.jobs,
          amount: dayMoneyText(board.totals.bookedCents),
        }),
      };
    case "noJobs":
      return { title: t("day.none"), ...(noJobsLine && { line: noJobsLine }) };
  }
}
