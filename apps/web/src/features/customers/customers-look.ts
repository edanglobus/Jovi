// Customers in the new look, in words (B958, design/v4/servlex-look pictures 13 and 51): the phone and what they
// paid in the row, what they owe in the panel, and Mark paid on the job itself.
import {
  type CustomerListItem,
  type CustomerOrder,
  dayMoneyText,
  firstNameOf,
  isJobOpen,
  type JobSearchPage,
  type JobSearchRow,
  owedOn,
  paidCents,
} from "@jovi/shared";
import type { DrawerOpenRowProps, DrawerStat } from "@jovi/ui/web";
import { personName, t } from "../../i18n";
import { originalText, stepCell } from "../jobs";
import { phoneText } from "../ui";
import { type DrawerCustomer, jobTotals, moneyText, shortDate, zoneDay } from "./customers";

const DAY_MS = 86_400_000;

/** "today", "tomorrow", "yesterday" or "Dec 15", in the business time zone: after a comma. */
function dayWord(at: string, timeZone: string, now: Date): string {
  const days = Math.round(
    (Date.parse(zoneDay(new Date(at), timeZone)) - Date.parse(zoneDay(now, timeZone))) / DAY_MS,
  );
  if (days === 0) return t("customers.look.today");
  if (days === 1) return t("customers.look.tomorrow");
  return days === -1 ? t("customers.look.yesterday") : shortDate(at, timeZone, now);
}

/** "House lockout, today"; "—" with no live job. */
export const lastJobWords = ({ lastJob }: CustomerListItem, timeZone: string, now: Date): string =>
  lastJob
    ? [lastJob.jobType, dayWord(lastJob.start, timeZone, now)].join(", ")
    : t("customers.none");

/** What they paid so far: $0 is an answer too. */
export const paidYouText = (cents: number): string =>
  cents === 0 ? dayMoneyText(0) : moneyText(cents);

/** What they owe: nothing in gray, and a job closed with no price is still not paid. */
export const owesYouCell = (cents: number | null | undefined) => ({
  top: cents === null ? t("customers.look.noPrice") : paidYouText(cents ?? 0),
  isOwed: cents !== 0 && cents !== undefined,
});

type Head = "customer" | "lastJob" | "jobs" | "paid" | "owes";
/** What a press on a head asks for first, then the other way round. A name and what they owe have one way. */
const HEAD_ORDERS: Record<Head, readonly [CustomerOrder, CustomerOrder?]> = {
  customer: ["name"],
  lastJob: ["last_job", "last_job_oldest"],
  jobs: ["jobs", "jobs_fewest"],
  paid: ["paid", "paid_least"],
  owes: ["owes"],
};

/** The head's own sign, and the order its press asks for. */
export function headSort(head: Head, order: CustomerOrder) {
  const [first, other] = HEAD_ORDERS[head];
  const isFirst = order === first;
  const isOther = order === other;
  const by: "down" | "up" | null =
    isOther || (isFirst && head === "customer") ? "up" : isFirst ? "down" : null;
  return { by, next: isFirst && other ? other : first };
}

/** "202-555-0160, 50 Linden Avenue, Springfield", under the name. */
export const reachLine = ({ phone, lastAddress }: DrawerCustomer): string =>
  [phoneText(phone), lastAddress].filter(Boolean).join(", ");

/**
 * Paid you, Jobs and Owes you. What they owe is the sum of the jobs here, so with more to load it is not known:
 * the last job stands in its place.
 */
export function numbersOf(
  pages: readonly JobSearchPage[],
  hasMore: boolean,
  businessId: string,
  { timeZone, now }: { timeZone: string; now: Date },
): DrawerStat[] {
  const { jobs, spentCents } = jobTotals(pages[0], businessId);
  const rows = pages.flatMap(({ items }) => items);
  const owed = rows.flatMap((job) => owedOn(job) ?? []);
  const cents = owed.reduce((sum, one) => sum + (one.cents ?? 0), 0);
  const last = rows[0];
  const third: DrawerStat[] = hasMore
    ? last
      ? [{ label: t("customers.column.lastJob"), value: shortDate(last.start, timeZone, now) }]
      : []
    : [
        {
          label: t("customers.look.owesYou"),
          // A job closed with no price yet is still not paid.
          value: owed.length > 0 && cents === 0 ? t("customers.look.noPrice") : paidYouText(cents),
          isOwed: owed.length > 0,
        },
      ];
  return [
    { label: t("customers.look.paidYou"), value: paidYouText(spentCents) },
    { label: t("customers.drawer.jobs"), value: String(jobs) },
    ...third,
  ];
}

const techWord = (job: JobSearchRow, me: string | null): string => {
  if (job.techId !== null && job.techId === me) return t("day.ownedByYou");
  const name = job.techId ? personName(job.techName) : job.techName;
  return name ? firstNameOf(name) || name : t("customers.drawer.noTech");
};

/** A job of theirs: "Business lockout" over "1018, today, Chris", then its money over its step. */
export function jobRowLook(
  job: JobSearchRow,
  timeZone: string,
  now: Date,
  me: string | null = null,
): Pick<DrawerOpenRowProps, "title" | "line" | "amount" | "step"> {
  const line = [
    t("customers.look.jobNumber", { number: job.number }),
    dayWord(job.start, timeZone, now),
    originalText(job, timeZone),
    techWord(job, me),
  ]
    .filter((part) => part !== null)
    .join(", ");
  return {
    title: job.jobType.name,
    line: job.notes ? `${line}\n${job.notes}` : line,
    ...endOf(job, now),
  };
}

/** Money says a job is done; what is not paid adds its word. */
function endOf(job: JobSearchRow, now: Date): Pick<DrawerOpenRowProps, "amount" | "step"> {
  const owed = owedOn(job);
  if (owed) {
    return {
      amount: owed.cents === null ? undefined : moneyText(owed.cents),
      step: { color: "late", words: t("customers.look.notPaid") },
    };
  }
  const cents = isJobOpen(job.status) ? null : job.status === "done" ? paidCents(job) : null;
  if (cents !== null) return { amount: moneyText(cents) };
  return { step: stepCell({ ...job, lateSince: null }, now) };
}
