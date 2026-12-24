// The filters both job lists share, from the request to what the database takes.
import type { JobFilters } from "@jovi/shared";
import type { JobFilterValues } from "./ports";

/** The database takes null for a filter left out. */
const orNull = <T>(value: T | undefined): T | null => value ?? null;

export const filterValues = (input: JobFilters): JobFilterValues => ({
  term: orNull(input.q),
  statuses: orNull(input.statuses),
  techIds: orNull(input.techIds),
  jobTypeIds: orNull(input.jobTypeIds),
  customerId: orNull(input.customerId),
  paymentMethods: orNull(input.paymentMethods),
  minAmountCents: orNull(input.minAmountCents),
  maxAmountCents: orNull(input.maxAmountCents),
  from: orNull(input.from),
  to: orNull(input.to),
  leadSources: orNull(input.leadSources),
  weekdays: orNull(input.weekdays),
  hours: orNull(input.hours),
  doneFrom: orNull(input.doneFrom),
  doneTo: orNull(input.doneTo),
  cancelKinds: orNull(input.cancelKinds),
  canceledFrom: orNull(input.canceledFrom),
  canceledTo: orNull(input.canceledTo),
  unpaid: orNull(input.unpaid),
});
