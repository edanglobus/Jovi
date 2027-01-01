// The customers list and one customer (F8, B25, B507): who sees what, and the words. The API picks,
// counts and sums; this only says it. Spec: agent-os/specs/2026-12-24-0400-phone-customers-v4
import {
  addDays,
  businessClock,
  type Cents,
  type CustomerCard,
  type CustomerListItem,
  customerListName,
  DEFAULT_LOCALE,
  dateTimeFormat,
  formatMoney,
  type JobSearchRow,
  oneLine,
  paidCents,
  statusWord,
  usPhoneText,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { commas, originalText } from "../job-words";
import { owedAmount } from "../not-paid";

type Businesses = Readonly<Record<string, readonly string[]>>;

/** May the person do it in this business? Display only: the API checks each call. */
export const mayIn = (
  businesses: Businesses,
  businessId: string,
  action: "customer.view" | "customer.edit" | "job.create",
): boolean => businesses[businessId]?.includes(action) ?? false;

/** Me shows "Customers" to someone with customer.view in any business. */
export const showCustomersButton = (businesses: Businesses): boolean =>
  Object.keys(businesses).some((id) => mayIn(businesses, id, "customer.view"));

/** "555-123-4567": the design shows US phones without the +1. */
export const phoneText = (phone: string): string => usPhoneText(phone);

/** "$680", and "$225.50" when there are cents. */
export const money = (cents: number): string =>
  formatMoney(cents as Cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true });

type DayWord = "today" | "yesterday" | "date";

/** Which day it was in the business: "Dec 14", with the year when it is not this one. */
function dayOf(at: string, timeZone: string, now: Date): { word: DayWord; date: string } {
  const { day } = businessClock(new Date(at), timeZone);
  const today = businessClock(now, timeZone).day;
  const date = dateTimeFormat(DEFAULT_LOCALE, {
    timeZone,
    month: "short",
    day: "numeric",
    ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }),
  }).format(new Date(at));
  if (day === today) return { word: "today", date };
  return { word: day === addDays(today, -1) ? "yesterday" : "date", date };
}

function dayText(at: string, timeZone: string, now: Date): string {
  const { word, date } = dayOf(at, timeZone, now);
  return word === "date" ? date : t(`customers.${word}`);
}

/** "Lockout, today". With no time zone yet only the type: never a wrong day. */
function lastJobLine(
  { lastJob }: CustomerListItem,
  timeZone: string | undefined,
  now: Date,
): string | undefined {
  if (!lastJob) return undefined;
  const type = lastJob.jobType;
  if (timeZone === undefined) return type;
  const { word, date } = dayOf(lastJob.start, timeZone, now);
  if (word === "today") return t("customers.lineToday", { type });
  if (word === "yesterday") return t("customers.lineYesterday", { type });
  return t("customers.line", { type, date });
}

/** One row of the list, with its day in the time zone of its own business. How many jobs only once they came back:
 * most have one. */
export const customerRow = (item: CustomerListItem, timeZone: string | undefined, now: Date) => ({
  title: customerListName(item) ?? phoneText(item.phone),
  line: lastJobLine(item, timeZone, now),
  end: item.pastJobCount > 1 ? t("customers.jobs", { count: item.pastJobCount }) : undefined,
});

/** Their newest job is today or still to come; unknown until the business's zone is read. */
const isComing = ({ lastJob }: CustomerListItem, timeZone: string, now: Date): boolean =>
  lastJob !== null &&
  businessClock(new Date(lastJob.start), timeZone).day >= businessClock(now, timeZone).day;

export interface ListPart {
  /** On the first row of a card. */
  title?: string;
  isFirst: boolean;
  isLast: boolean;
}

/** The cards of the list, by row: who has a job today or later, then everyone else. The API's order stays. */
export function listParts(
  items: readonly CustomerListItem[],
  timeZones: Readonly<Record<string, string | undefined>>,
  now: Date,
): ListPart[] {
  // The last one still to come ends the first card: a customer with no job stands between by when they were saved.
  const coming =
    items.findLastIndex((item) => {
      const timeZone = timeZones[item.businessId];
      return timeZone !== undefined && isComing(item, timeZone, now);
    }) + 1;
  return items.map((_, index) => {
    const isFirst = index === 0 || index === coming;
    const title = t(index < coming ? "customers.coming" : "customers.lately");
    return {
      ...(isFirst && { title }),
      isFirst,
      isLast: index === items.length - 1 || index === coming - 1,
    };
  });
}

/** The zone of one customer's dates (B164): the business's, else the phone's while it loads or fails, else UTC. */
export const cardTimeZone = (
  businessZone: string | undefined,
  phoneZone: string | undefined,
): string => businessZone ?? phoneZone ?? "UTC";

/** "Customer since March"; another year "Customer since March 2025". */
function sinceText(createdAt: string, timeZone: string, now: Date): string {
  const yearOf = (at: Date) => businessClock(at, timeZone).day.slice(0, 4);
  const at = new Date(createdAt);
  const month = dateTimeFormat(DEFAULT_LOCALE, {
    timeZone,
    month: "long",
    ...(yearOf(at) !== yearOf(now) && { year: "numeric" }),
  }).format(at);
  return t("customers.since", { month });
}

/** What the page says of the customer. The numbers are the API's. */
export function customerFacts(customer: CustomerCard, timeZone: string, now: Date) {
  const {
    name,
    company,
    properties,
    createdAt,
    spentCents,
    pastJobCount,
    lastJob,
    email,
    emailAddedBy,
  } = customer;
  return {
    title: name ?? company ?? t("customers.noName"),
    since: sinceText(createdAt, timeZone, now),
    numbers: [
      { label: t("customers.spent"), value: money(spentCents) },
      { label: t("customers.jobsTitle"), value: String(pastJobCount) },
      {
        label: t("customers.lastJob"),
        value: lastJob ? dayText(lastJob.start, timeZone, now) : t("customers.none"),
      },
    ],
    contacts: [
      ...(company ? [{ label: t("customers.company"), value: company }] : []),
      ...(email
        ? [
            {
              label: emailAddedBy
                ? t("customers.emailAddedBy", { name: personName(emailAddedBy.name) })
                : t("newJob.email.label"),
              value: email,
            },
          ]
        : []),
    ],
    properties: properties.map(({ label, address }, at) => ({
      // Two can have the same name.
      id: `property ${at + 1}`,
      label: label ?? t("customers.property", { number: at + 1 }),
      value: address,
    })),
  };
}

/** What an open job was quoted and a done one paid, or what is still owed (B933); nothing when canceled. */
function jobMoney(job: JobSearchRow): string | undefined {
  const { status, quotedPriceCents } = job;
  if (job.notPaid) return owedAmount(job);
  const paid = paidCents(job);
  if (status === "done") return paid === null ? undefined : money(paid);
  if (status === "canceled" || quotedPriceCents === null) return undefined;
  return t("search.quote", { amount: money(quotedPriceCents) });
}

/** One job of the customer: "Lockout · #1042" over "Today, Dani, Canceled" and its notes, then its money. */
export function cardJobRow(job: JobSearchRow, timeZone: string, now: Date) {
  const parts = [
    dayText(job.start, timeZone, now),
    // An imported job has only the tech's name of the file.
    ...(job.techId ? [personName(job.techName)] : job.techName ? [job.techName] : []),
    // The money of a job says it is done: only another status is said.
    ...(job.status === "done" && (job.amountCents !== null || job.notPaid)
      ? []
      : [t(`status.${statusWord(job.status)}`)]),
    originalText(job, timeZone),
  ];
  return {
    title: t("search.rowTitle", { type: job.jobType.name, number: job.number }),
    line: job.notes ? `${commas(parts)}\n${job.notes}` : commas(parts),
    amount: jobMoney(job),
  };
}

export type CustomersState = "loading" | "offline" | "failed" | "ready";

/** What the list or the customer shows: a failed reload keeps the last read. */
export function customersScreenState(query: {
  isPending: boolean;
  hasData: boolean;
  errorCode: string | null;
}): CustomersState {
  if (query.hasData) return "ready";
  if (query.isPending) return "loading";
  return query.errorCode === "service_unavailable" ? "offline" : "failed";
}

/** The search sent to the API: 2 or more characters, else the whole list. */
export const searchTerm = (typed: string): string | undefined => {
  const term = oneLine(typed);
  return term.length >= 2 ? term : undefined;
};

/** "New job for Tom": the first word of the name (design shows "Tom" for "Tom Becker"). */
export function newJobButtonLabel({
  name,
  company,
}: Pick<CustomerCard, "name" | "company">): string {
  const first = name?.trim().split(/\s+/)[0] || company;
  return first ? t("customers.newJobFor", { name: first }) : t("customers.newJob");
}

/** New job for this customer needs job.create in the customer's own business. */
export const showNewJobButton = (businesses: Businesses, businessId: string): boolean =>
  mayIn(businesses, businessId, "job.create");
