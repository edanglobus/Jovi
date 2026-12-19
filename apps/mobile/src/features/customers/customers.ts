// The customers list and card (F8, B25). The API picks who sees which customer and sums the
// money; this only words and formats it. Spec: agent-os/specs/2026-12-15-0157-customer-history
import {
  type Cents,
  type CustomerListItem,
  DEFAULT_LOCALE,
  formatDate,
  formatMoney,
  formatUsPhone,
  type JobListItem,
  type JobSearchPage,
  type PhoneE164,
} from "@jovi/shared";
import { personName, t } from "../../i18n";

/** The Jobs tab shows "Customers" to someone with customer.view in any business (display only). */
export const showCustomersButton = (businesses: Record<string, readonly string[]>): boolean =>
  Object.values(businesses).some((actions) => actions.includes("customer.view"));

/** "(555) 123-4567": the design shows US phones without the +1. */
const phoneText = (phone: string): string => formatUsPhone(phone as PhoneE164).replace(/^\+1 /, "");

const money = (cents: number): string => formatMoney(cents as Cents, DEFAULT_LOCALE);

const jobsText = (count: number): string => t("customers.jobs", { count });

/** One list row: name, phone, "N jobs", and what they paid in that business. */
export const customerRow = (item: CustomerListItem) => ({
  title: item.name ?? t("customers.noName"),
  phone: phoneText(item.phone),
  jobs: jobsText(item.pastJobCount),
  spent: money(item.spentCents),
});

/** "Total spent" and "N jobs" of the card, from searchJobs totals of the customer's business. */
export function cardTotals(page: JobSearchPage, businessId: string) {
  const totals = page.totals.find((total) => total.businessId === businessId);
  return {
    label: t("customers.totalSpent"),
    spent: money(totals?.amountCents ?? 0),
    jobs: jobsText(totals?.jobs ?? 0),
  };
}

/** The card's phone and last address line. */
export const cardSubtitle = (phone: string, lastAddress: string | null): string =>
  lastAddress
    ? t("customers.cardSubtitle", { phone: phoneText(phone), address: lastAddress })
    : phoneText(phone);

export type CardStatus = "done" | "canceled" | "open";

/** Done and canceled as they are; any other status is still open. */
export const cardStatus = (status: JobListItem["status"]): CardStatus =>
  status === "done" || status === "canceled" ? status : "open";

/** The card's date zone (B164): the business's, else the phone's while it loads or fails, else UTC. */
export const cardTimeZone = (
  businessZone: string | undefined,
  phoneZone: string | undefined,
): string => businessZone ?? phoneZone ?? "UTC";

/** One job of the card: type, date in the business zone, tech (when there is one), status word. */
export function cardJobRow(job: JobListItem, timeZone: string) {
  const date = formatDate(job.start, { locale: DEFAULT_LOCALE, timeZone, show: "date" });
  return {
    title: job.jobType.name,
    subtitle: job.techId
      ? t("customers.jobLineTech", { number: job.number, date, tech: personName(job.techName) })
      : t("customers.jobLine", { number: job.number, date }),
    status: t(`customers.status.${cardStatus(job.status)}`),
  };
}

/** "No customers yet" with no search; "No customers match" when a search found none. */
export const customersEmptyText = (search: string | undefined): string =>
  search?.trim() ? t("customers.noMatch") : t("customers.empty");

export type CustomersState = "loading" | "offline" | "failed" | "ready";

/** What the list or card shows: a failed reload keeps the last read. */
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
  const term = typed.trim();
  return term.length >= 2 ? term : undefined;
};

/** "New job for Tom": the first word of the name (design shows "Tom" for "Tom Becker"). */
export function newJobButtonLabel(name: string | null): string {
  const first = name?.trim().split(/\s+/)[0];
  return first ? t("customers.newJobFor", { name: first }) : t("customers.newJob");
}

/** The card's New job button needs job.create in the card's business (display only; the API checks). */
export const showNewJobButton = (
  businesses: Record<string, readonly string[]>,
  businessId: string,
): boolean => businesses[businessId]?.includes("job.create") ?? false;
