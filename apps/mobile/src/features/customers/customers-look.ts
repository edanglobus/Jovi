// The words of Customers and one customer in the new look (B914, design/v4/servlex-look/8-the-business.webp): "Rekey, on
// Wednesday", "Coming up" and "Before". What is shown to whom, and the sums, are those of customers.ts.
import {
  addDays,
  businessClock,
  type CustomerCard,
  type CustomerListItem,
  customerListName,
  DEFAULT_LOCALE,
  dateTimeFormat,
  isJobOpen,
  type JobSearchRow,
  paidCents,
  STEP_LOOK,
  shortAddress,
  shortNames,
  statusWord,
  stepTextKey,
  weekdayName,
} from "@jovi/shared";
import type { JobRowProps } from "@jovi/ui";
import { personName, t } from "../../i18n";
import { commas, originalText, timeText } from "../job-words";
import { customerFacts, money, phoneText } from "./customers";

/** The days from the business's today to that day: 1 is tomorrow. */
function daysTo(at: string, timeZone: string, now: Date): number {
  const { day } = businessClock(new Date(at), timeZone);
  const today = businessClock(now, timeZone).day;
  return (Date.parse(day) - Date.parse(today)) / 86_400_000;
}

/** "Wednesday" within the week ahead, else "November 21", with the year when it is not this one. */
function dayWord(at: string, timeZone: string, now: Date): string {
  const days = daysTo(at, timeZone, now);
  const today = businessClock(now, timeZone);
  if (days > 1 && days < 7) {
    const day = new Date(`${addDays(today.day, days)}T00:00:00Z`);
    return weekdayName(day.getUTCDay(), DEFAULT_LOCALE);
  }
  const { day } = businessClock(new Date(at), timeZone);
  return dateTimeFormat(DEFAULT_LOCALE, {
    timeZone,
    month: "long",
    day: "numeric",
    ...(day.slice(0, 4) !== today.day.slice(0, 4) && { year: "numeric" }),
  }).format(new Date(at));
}

/** "Rekey, today", "Rekey, on Wednesday", "Rekey, November 21". With no time zone yet only the type. */
function lastJobLine(
  { lastJob }: CustomerListItem,
  timeZone: string | undefined,
  now: Date,
): string | undefined {
  if (!lastJob) return undefined;
  const type = lastJob.jobType;
  if (timeZone === undefined) return type;
  const days = daysTo(lastJob.start, timeZone, now);
  if (days === 0) return t("customers.lineToday", { type });
  if (days === -1) return t("customers.lineYesterday", { type });
  if (days === 1) return t("customers.look.tomorrow", { type });
  const day = dayWord(lastJob.start, timeZone, now);
  return days > 1 && days < 7
    ? t("customers.look.onDay", { type, day })
    : t("customers.line", { type, date: day });
}

/** Null: nothing. 0: a job closed with no price yet, still not paid. */
const owedEnd = ({ owesCents }: CustomerListItem): JobRowProps["end"] =>
  typeof owesCents === "number"
    ? { top: owesCents === 0 ? t("notPaid.noPrice") : money(owesCents), topColor: "late" }
    : undefined;

/** One row of the list; the money is what they paid so far, or owe where that is asked, and nothing when that is nothing. */
export const customerLook = (
  item: CustomerListItem,
  timeZone: string | undefined,
  now: Date,
  hasOwed = false,
): Pick<JobRowProps, "title" | "line" | "end"> => ({
  title: customerListName(item) ?? phoneText(item.phone),
  line: lastJobLine(item, timeZone, now),
  end: hasOwed ? owedEnd(item) : item.spentCents > 0 ? { top: money(item.spentCents) } : undefined,
});

const monthOf = (at: Date, timeZone: string, now: Date) =>
  dateTimeFormat(DEFAULT_LOCALE, {
    timeZone,
    month: "long",
    ...(businessClock(at, timeZone).day.slice(0, 4) !==
      businessClock(now, timeZone).day.slice(0, 4) && { year: "numeric" }),
  }).format(at);

/** "Jan 1": a day close to now needs no year, also over New Year. */
const lastDay = (at: string, timeZone: string, said: string, now: Date) =>
  Math.abs(daysTo(at, timeZone, now)) < 180 ? said.replace(/, \d{4}$/, "") : said;

/** The top of a customer's page: "1 Bank St, Summit. With you since March." and three numbers. */
export function customerHead(
  customer: CustomerCard,
  jobs: number | undefined,
  timeZone: string,
  now: Date,
) {
  const { title, numbers, contacts, properties } = customerFacts(customer, timeZone, now);
  const [spent, past, last] = numbers;
  const month = monthOf(new Date(customer.createdAt), timeZone, now);
  const address = customer.lastAddress && shortAddress(customer.lastAddress);
  const { lastJob } = customer;
  const count = jobs ?? customer.pastJobCount;
  return {
    title,
    subtitle: address
      ? t("customers.look.addressSince", { address, month })
      : t("customers.look.since", { month }),
    numbers: [
      ...(spent ? [{ ...spent, label: t("customers.look.paid") }] : []),
      ...(past ? [{ ...past, value: String(count) }] : []),
      ...(last && lastJob
        ? [{ ...last, value: lastDay(lastJob.start, timeZone, last.value, now) }]
        : []),
    ],
    jobsTab: count > 0 ? t("customers.look.tab.jobs", { count }) : t("customers.jobsTitle"),
    /** The title names them already, so the company shows only beside a name. */
    facts: [
      ...contacts
        .filter(({ value }) => value !== title)
        .map((fact) => ({ id: fact.label, ...fact })),
      ...properties,
    ],
  };
}

/** One part of their jobs, a row at a time: the first one has the title. */
export type CustomerJob = {
  job: JobSearchRow;
  part: { title?: string; titleStep: "accepted" | "done"; isFirst: boolean; isLast: boolean };
};

const partOf = (jobs: JobSearchRow[], title: string, titleStep: "accepted" | "done") =>
  jobs.map(
    (job, index): CustomerJob => ({
      job,
      part: {
        ...(index === 0 && { title }),
        titleStep,
        isFirst: index === 0,
        isLast: index === jobs.length - 1,
      },
    }),
  );

/** What is still open, the soonest first, then the rest as they came. A job past its time still needs somebody. */
export function customerJobs(jobs: readonly JobSearchRow[]): CustomerJob[] {
  const open = jobs
    .filter(({ status }) => isJobOpen(status))
    .sort((one, other) => Date.parse(one.start) - Date.parse(other.start));
  return [
    ...partOf(open, t("day.comingUp"), "accepted"),
    ...partOf(
      jobs.filter(({ status }) => !isJobOpen(status)),
      t("customers.look.before"),
      "done",
    ),
  ];
}

const JUST_BEFORE: Record<
  number,
  "customers.today" | "customers.yesterday" | "customers.look.tomorrowDay"
> = {
  [-1]: "customers.yesterday",
  0: "customers.today",
  1: "customers.look.tomorrowDay",
};

/** First name of a tech; an imported job has only the name of the file. */
const techWord = ({ techId, techName }: JobSearchRow, me: string | null): string | null => {
  if (!techId) return techName;
  if (techId === me) return t("day.ownedByYou");
  const name = personName(techName);
  return shortNames([{ id: techId, name }]).get(techId) || name;
};

/** What is owed or was paid, or the told price of an open one; nothing when canceled. */
function moneyOf(job: JobSearchRow) {
  const { status, notPaid, quotedPriceCents } = job;
  if (status === "canceled") return undefined;
  const cents = notPaid
    ? notPaid.totalCents
    : status === "done"
      ? paidCents(job)
      : quotedPriceCents;
  return cents === null ? undefined : money(cents);
}

type End = NonNullable<JobRowProps["end"]>;

/** Its step in its color; a done job says it by its money, and only what is not paid adds a word. */
function endOf(job: JobSearchRow): End {
  const top = moneyOf(job);
  const amount = top === undefined ? {} : { top };
  if (job.notPaid) return { ...amount, under: t("search.chip.unpaid"), underColor: "late" };
  const step = statusWord(job.status);
  if (step === "canceled") return { under: t("status.canceled") };
  if (step === "done" && top !== undefined) return amount;
  return { ...amount, under: t(stepTextKey(step)), underColor: STEP_LOOK[step].color };
}

/** One job of the customer: "Rekey" over "Wednesday, 2:00 PM, Mike", then its money over its step. */
export function customerJobLook(
  job: JobSearchRow,
  timeZone: string,
  now: Date,
  me: string | null = null,
): Pick<JobRowProps, "title" | "line" | "note" | "end"> {
  const known = JUST_BEFORE[daysTo(job.start, timeZone, now)];
  return {
    title: job.jobType.name,
    line: commas([
      known ? t(known) : dayWord(job.start, timeZone, now),
      isJobOpen(job.status) ? timeText(job.start, timeZone) : null,
      techWord(job, me),
      originalText(job, timeZone),
    ]),
    note: job.notes ?? undefined,
    end: endOf(job),
  };
}
