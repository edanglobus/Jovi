// What the label of Name says about the customer (F1, B83, B858).
import { type Cents, type CustomerLookup, formatMoney } from "@jovi/shared";
import { t } from "../../i18n";

/** "3 past jobs, last $180"; no amount with no done job; "new customer" with no jobs. */
export function customerNote(customer: CustomerLookup): string {
  if (customer.pastJobCount === 0) return t("newJob.newCustomer");
  const count = t("newJob.pastJobs", { count: customer.pastJobCount });
  if (customer.lastJobAmountCents === null) return count;
  const amount = formatMoney(customer.lastJobAmountCents as Cents, undefined, undefined, {
    trimZeroCents: true,
  });
  return t("newJob.lastAmount", { count, amount });
}
