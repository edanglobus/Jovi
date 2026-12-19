// The owner web's customers table (F8, F10, design new-customers-owner-and-dispatcher): which
// business, the search body, row and drawer words, paging and page states. The API finds,
// counts and sums; this only asks and shows.
// Spec: agent-os/specs/2026-12-15-0555-web-customers
import {
  type BusinessActions,
  type Cents,
  type CustomerListItem,
  type CustomerSearch,
  type CustomerSearchPage,
  DEFAULT_LOCALE,
  formatMoney,
  type JobListItem,
  type JobSearch,
  type JobSearchPage,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import {
  firstBusinessWith,
  type PageState,
  pageState,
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
}): CustomerSearch => ({
  businessId: ask.businessId,
  limit: CUSTOMERS_PAGE_SIZE,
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

export const nameText = (customer: Pick<CustomerListItem, "name">): string =>
  customer.name ?? t("customers.noName");

/** "Dec 15" in the business time zone, whatever the browser's. */
export const shortDate = (at: string, timeZone: string): string =>
  new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone, month: "short", day: "numeric" }).format(
    new Date(at),
  );

/** "Dec 15 · Rekey", or "—" with no live job. */
export const lastJobText = (customer: CustomerListItem, timeZone: string): string =>
  customer.lastJob
    ? t("customers.lastJob", {
        date: shortDate(customer.lastJob.start, timeZone),
        jobType: customer.lastJob.jobType,
      })
    : t("customers.none");

export const moneyText = (cents: number): string => formatMoney(cents as Cents);

/** "412 customers" */
export const countText = (page: CustomerSearchPage | undefined): string =>
  t("customers.count", { count: page?.total ?? 0 });

/** "Showing 26–40 of 40 customers" for page `pageNumber` (1 based). */
export function showingText(page: CustomerSearchPage, pageNumber: number): string {
  const from = (pageNumber - 1) * CUSTOMERS_PAGE_SIZE + 1;
  return t("customers.showing", { from, to: from + page.items.length - 1, count: page.total });
}

/** The drawer's line: "(718) 555-0199 · 88 Bay Ridge Pkwy", or the phone alone. */
export const drawerLine = (customer: Pick<CustomerListItem, "phone" | "lastAddress">): string =>
  customer.lastAddress
    ? t("customers.drawer.line", {
        phone: phoneText(customer.phone),
        address: customer.lastAddress,
      })
    : phoneText(customer.phone);

/** The customer's job count and done total in their business (totals are per business). */
export function jobTotals(
  page: JobSearchPage | undefined,
  businessId: string,
): { jobs: number; amountCents: number } {
  const totals = page?.totals.find((one) => one.businessId === businessId);
  return { jobs: totals?.jobs ?? 0, amountCents: totals?.amountCents ?? 0 };
}

/** A drawer job row's title: its number, then its type (design order, issue 150). */
export const jobTitle = (job: Pick<JobListItem, "number" | "jobType">): string =>
  t("customers.jobTitle", { number: job.number, type: job.jobType.name });

/** "Dec 17 · Dani · $971.50"; open jobs have no amount, a job with no tech says so. */
export function jobLine(job: JobListItem, timeZone: string): string {
  const date = shortDate(job.start, timeZone);
  const tech = job.techId ? personName(job.techName) : t("customers.drawer.noTech");
  return job.status === "done" && job.amountCents !== null
    ? t("customers.drawer.jobLineDone", { date, tech, amount: moneyText(job.amountCents) })
    : t("customers.drawer.jobLine", { date, tech });
}

/** The page's states: the shared ones, a held list after a failed reload, and no business. */
export type CustomersPageState = PageState | "stale" | "no_access";

const lostAccess = (errorCode: string | null) =>
  errorCode === "not_found" || errorCode === "permission_denied";

/**
 * Which state the page shows. Loading until the business time zone is known, the error state
 * when it can't be read. A failed reload keeps the held list (offline banner for no connection,
 * stale banner for any other failure), unless access is gone (403, 404).
 */
export function customersState(query: QueryView, zone: ZoneState): CustomersPageState {
  if (zone === "failed") return "error";
  if (zone === "loading") return "loading";
  if (lostAccess(query.errorCode)) return "error";
  const state = pageState(query);
  return state === "error" && query.hasData ? "stale" : state;
}

// Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras (B255)
/** What the drawer needs of a customer: a list row, or getCustomer's answer (Open from a job). */
export type DrawerCustomer = Pick<
  CustomerListItem,
  "id" | "businessId" | "name" | "phone" | "lastAddress"
>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The page's URL search: `customer`, the customer whose drawer opens (the job drawer's Open). */
export const customersSearch = (search: Record<string, unknown>): { customer?: string } =>
  typeof search.customer === "string" && UUID.test(search.customer)
    ? { customer: search.customer }
    : {};
