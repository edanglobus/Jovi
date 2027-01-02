// The owner web's customers table (F8, F10, design new-customers-owner-and-dispatcher): which
// business, the search body, row and drawer words, paging and page states. The API finds,
// counts and sums; this only asks and shows.
// Spec: agent-os/specs/2026-12-15-0555-web-customers
import {
  type BusinessActions,
  businessClock,
  type Cents,
  type CustomerListItem,
  type CustomerMix,
  type CustomerSearch,
  type CustomerSearchPage,
  customerListName,
  DEFAULT_CUSTOMER_ORDER,
  DEFAULT_LOCALE,
  formatMoney,
  isCustomerFiltered,
  isJobOpen,
  type JobListItem,
  type JobSearch,
  type JobSearchPage,
  type JobSearchRow,
  paidCents,
} from "@jovi/shared";
import type { DataTableTextProps, DrawerStat } from "@jovi/ui/web";
import { personName, t } from "../../i18n";
import { originalText } from "../jobs";
import {
  firstBusinessWith,
  heldState,
  owedText,
  type PageState,
  phoneText,
  type QueryView,
  type ZoneState,
} from "../ui";

/** Customers per page (spec: 25, server paging). */
export const CUSTOMERS_PAGE_SIZE = 25;
/** Jobs per drawer page; "Show more jobs" adds the next. */
export const CUSTOMER_JOBS_PAGE_SIZE = 25;

/**
 * The business the page shows: the first by id with customer.view (the list) and job.view_all
 * (every job in the drawer, and the time zone from the calendar). Display only, the API decides.
 */
export const customersBusiness = (businesses: BusinessActions): string | null =>
  firstBusinessWith(businesses, ["customer.view", "job.view_all"]);

/** The list body: `q` and `cursor` only when set (the search text never goes in a URL). */
export const searchBody = (ask: {
  businessId: string;
  q: string | undefined;
  cursor: string | undefined;
  mix?: CustomerMix;
}): CustomerSearch => ({
  businessId: ask.businessId,
  limit: CUSTOMERS_PAGE_SIZE,
  // By the last job first, as the phone: an import saves customers of years ago last.
  order: ask.mix?.order ?? DEFAULT_CUSTOMER_ORDER,
  ...(ask.mix && isCustomerFiltered(ask.mix.filters) && { filters: ask.mix.filters }),
  ...(ask.q && { q: ask.q }),
  ...(ask.cursor && { cursor: ask.cursor }),
});

/** One customer's jobs for the drawer, newest first. */
export const jobsBody = (ask: {
  businessId: string;
  customerId: string;
  cursor: string | undefined;
}): JobSearch => ({
  businessId: ask.businessId,
  customerId: ask.customerId,
  limit: CUSTOMER_JOBS_PAGE_SIZE,
  ...(ask.cursor && { cursor: ask.cursor }),
});

export const nameText = ({ name, company }: Pick<CustomerListItem, "name" | "company">): string =>
  name ?? company ?? t("customers.noName");

export const zoneDay = (at: Date, timeZone: string): string => businessClock(at, timeZone).day;
const yearOf = (at: Date, timeZone: string) => zoneDay(at, timeZone).slice(0, 4);

/** "Dec 15" in the business time zone, whatever the browser's; with the year when it is not this one. */
export const shortDate = (at: string, timeZone: string, now: Date): string =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone,
    month: "short",
    day: "numeric",
    ...(yearOf(new Date(at), timeZone) !== yearOf(now, timeZone) && { year: "numeric" }),
  }).format(new Date(at));

/** "Today", or "Dec 15", in the business time zone. */
const dayText = (at: string, timeZone: string, now: Date): string =>
  zoneDay(new Date(at), timeZone) === zoneDay(now, timeZone)
    ? t("customers.today")
    : shortDate(at, timeZone, now);

/** Name and company over address. Neither: the phone, as nothing else in the row has it. */
export const customerText = (customer: CustomerListItem): DataTableTextProps => ({
  top: customerListName(customer) ?? phoneText(customer.phone),
  ...(customer.lastAddress && { bottom: customer.lastAddress }),
});

/** "Dec 15" over "Rekey", or "—" with no live job. */
export const lastJobText = (
  { lastJob }: CustomerListItem,
  timeZone: string,
  now: Date,
): DataTableTextProps =>
  lastJob
    ? { top: dayText(lastJob.start, timeZone, now), bottom: lastJob.jobType }
    : { top: t("customers.none") };

/** A card's line: "Dec 15, Rekey, 6 jobs", or "6 jobs". */
export function cardLine(customer: CustomerListItem, timeZone: string, now: Date): string {
  const { lastJob, pastJobCount } = customer;
  const jobs = t("customers.jobs", { count: pastJobCount });
  return lastJob
    ? t("customers.cardLine", {
        date: dayText(lastJob.start, timeZone, now),
        jobType: lastJob.jobType,
        jobs,
      })
    : jobs;
}

export const moneyText = (cents: number): string => formatMoney(cents as Cents);

/** What they paid so far; "—" with nothing yet, so the ones who paid stand out. */
export const spentText = (cents: number): string =>
  cents === 0 ? t("customers.none") : moneyText(cents);

/** The pages read so far as one: every customer once, and the newest page's count and cursor. */
export function heldPage(pages: readonly CustomerSearchPage[]): CustomerSearchPage | undefined {
  const last = pages.at(-1);
  if (!last || pages.length === 1) return last;
  // A new job between two reads can put a customer on both pages.
  const items = new Map<string, CustomerListItem>();
  for (const page of pages) {
    for (const customer of page.items)
      if (!items.has(customer.id)) items.set(customer.id, customer);
  }
  return { ...last, items: [...items.values()] };
}

/** "25 of 412 customers"; with no next page the rows are all there is, whatever the last count said. */
export const heldText = (page: CustomerSearchPage): string =>
  t("customers.held", {
    shown: page.items.length,
    count: page.nextCursor === null ? page.items.length : page.total,
  });

/** The customer's job count and what they paid, tax in it, in their business (totals are per business). */
export function jobTotals(
  page: JobSearchPage | undefined,
  businessId: string,
): { jobs: number; spentCents: number } {
  const totals = page?.totals.find((one) => one.businessId === businessId);
  return { jobs: totals?.jobs ?? 0, spentCents: (totals && paidCents(totals)) ?? 0 };
}

/** What New job starts with. */
export const newJobFor = ({ businessId, phone, name, lastAddress }: DrawerCustomer) => ({
  businessId,
  phone,
  name,
  address: lastAddress,
});

/** "New job for Sarah" */
export const newJobText = ({
  name,
  company,
}: Pick<CustomerListItem, "name" | "company">): string => {
  const first = name?.trim().split(/\s+/)[0] || company;
  return first ? t("customers.drawer.newJob", { name: first }) : t("customers.drawer.newJobNoName");
};

/** The panel's numbers. The newest job is the answer's first row; none: no Last job. */
export function statsOf(
  first: JobSearchPage,
  businessId: string,
  timeZone: string,
  now: Date,
): DrawerStat[] {
  const { jobs, spentCents } = jobTotals(first, businessId);
  const last = first.items[0];
  return [
    {
      label: t("customers.drawer.spent"),
      value: moneyText(spentCents),
    },
    { label: t("customers.drawer.jobs"), value: String(jobs) },
    ...(last
      ? [
          {
            label: t("customers.column.lastJob"),
            value: dayText(last.start, timeZone, now),
          },
        ]
      : []),
  ];
}

/** "1042, Dec 17, Dani" with its number sign; a job with no tech says so. */
export const jobLine = (job: JobListItem, timeZone: string, now: Date): string =>
  t("customers.drawer.jobLine", {
    number: job.number,
    date: [shortDate(job.start, timeZone, now), originalText(job, timeZone)]
      .filter((part) => part !== null)
      .join(", "),
    tech: job.techId ? personName(job.techName) : (job.techName ?? t("customers.drawer.noTech")),
  });

/** `jobLine`, and the job's notes on a line of their own (B650). */
export const jobRowLine = (job: JobSearchRow, timeZone: string, now: Date): string =>
  job.notes ? `${jobLine(job, timeZone, now)}\n${job.notes}` : jobLine(job, timeZone, now);

/** The same jobs with no notes: once the customer themselves is refused. */
export const withoutNotes = (pages: JobSearchPage[]): JobSearchPage[] =>
  pages.map((page) => ({ ...page, items: page.items.map((job) => ({ ...job, notes: null })) }));

/** The loaded jobs in two parts: what is still open, the soonest first, and the rest as they came. */
export function jobParts(rows: JobSearchRow[]): { ahead: JobSearchRow[]; before: JobSearchRow[] } {
  const ahead = rows.filter(({ status }) => isJobOpen(status));
  return {
    ahead: ahead.sort((one, other) => Date.parse(one.start) - Date.parse(other.start)),
    before: rows.filter(({ status }) => !isJobOpen(status)),
  };
}

/** What a done job was paid with its tax, or what is still owed (B933); an open one has no amount. */
export function doneAmount(job: JobListItem): string | undefined {
  if (job.notPaid) return owedText(job.notPaid);
  const cents = job.status === "done" ? paidCents(job) : null;
  return cents === null ? undefined : moneyText(cents);
}

/** The page's states: the shared ones, a held list after a failed reload, and no business. */
export type CustomersPageState = PageState | "stale" | "no_access";

/**
 * Which state the page shows. Loading until the business time zone is known, the error state
 * when it can't be read. A failed reload keeps the held list (offline banner for no connection,
 * stale banner for any other failure), unless access is gone (403, 404).
 */
export function customersState(query: QueryView, zone: ZoneState): CustomersPageState {
  if (zone === "failed") return "error";
  if (zone === "loading") return "loading";
  return heldState(query);
}

// Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras (B255)
/** What the drawer needs of a customer: a list row, or getCustomer's answer (Open from a job). */
export type DrawerCustomer = Pick<
  CustomerListItem,
  "id" | "businessId" | "name" | "company" | "phone" | "lastAddress"
>;
