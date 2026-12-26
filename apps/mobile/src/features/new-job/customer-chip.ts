// The line under Phone for a known customer (F1, B83, B379), and when the Name field folds into it.
import { type Cents, type CustomerLookup, formatMoney } from "@jovi/shared";
import { t } from "../../i18n";

function pastJobsText(customer: CustomerLookup): string {
  const count = t("newJob.pastJobs", { count: customer.pastJobCount });
  if (customer.lastJobAmountCents === null) return count;
  const amount = formatMoney(customer.lastJobAmountCents as Cents, undefined, undefined, {
    trimZeroCents: true,
  });
  return t("newJob.lastAmount", { count, amount });
}

/** "Sarah Miller · 3 past jobs, last $180"; no amount with no done job; "New customer" with no jobs. */
export function customerChipText(customer: CustomerLookup): string {
  if (customer.pastJobCount === 0) return t("newJob.newCustomer");
  const jobs = pastJobsText(customer);
  const name = customer.name ?? customer.company;
  return name ? t("newJob.knownCustomer", { name, jobs }) : jobs;
}

/**
 * Shows the Name field? Not when the line under Phone already says this name. "Change name" and typing
 * in the field keep it open, so it never goes away under the owner's fingers.
 */
export function showsName(input: {
  name: string;
  customer: CustomerLookup | null;
  isKeptOpen: boolean;
}): boolean {
  const { name, customer, isKeptOpen } = input;
  // "New customer" has no name in it.
  const nameInLine = customer && customer.pastJobCount > 0 ? customer.name : null;
  return isKeptOpen || !nameInLine || name !== nameInLine;
}
