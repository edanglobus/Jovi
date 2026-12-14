// The line under a known customer's name on New job: past jobs and the last amount (F1, B83).
import { type Cents, type CustomerLookup, formatMoney } from "@jovi/shared";
import { t } from "../../i18n";

/** "3 previous jobs, last $180"; the count alone with no done job; "New customer" with no jobs. */
export function customerChipText(customer: CustomerLookup): string {
  if (customer.pastJobCount === 0) return t("newJob.newCustomer");
  const count = t("newJob.pastJobs", { count: customer.pastJobCount });
  if (customer.lastJobAmountCents === null) return count;
  const amount = formatMoney(customer.lastJobAmountCents as Cents, undefined, undefined, {
    trimZeroCents: true,
  });
  return t("newJob.lastAmount", { count, amount });
}
