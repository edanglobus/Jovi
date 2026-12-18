// One customer's card (B25): the customer, their jobs and totals from the job search, and the
// business time zone for the job dates (the business's, never the phone's).
import { getCustomer, searchJobs } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { useBusinessTimeZone } from "../../shell";
import { cardTimeZone, customersScreenState } from "../customers";

/** Most jobs the card reads: one search page (paging the history is out of scope). */
const CARD_JOBS = 100;

export function useCustomer(businessId: string, customerId: string) {
  const customer = useQuery({
    queryKey: ["customers", "card", businessId, customerId],
    queryFn: async () =>
      valueOrThrow(await api.call(getCustomer, { params: { customerId }, query: { businessId } }))
        .customer,
    gcTime: 0,
  });
  const jobs = useQuery({
    queryKey: ["customers", "jobs", businessId, customerId],
    queryFn: async () =>
      valueOrThrow(
        await api.call(searchJobs, { body: { businessId, customerId, limit: CARD_JOBS } }),
      ),
    gcTime: 0,
  });
  // Every member reads the business zone (B164), fresh on open and back in front (B222).
  const businessZone = useBusinessTimeZone(businessId);
  const failed = customer.error ?? jobs.error;
  const state = customersScreenState({
    isPending: customer.isPending || jobs.isPending,
    hasData: customer.data !== undefined && jobs.data !== undefined,
    errorCode: failed instanceof ApiFailure ? failed.code : null,
  });
  const timeZone = cardTimeZone(businessZone, Intl.DateTimeFormat().resolvedOptions().timeZone);
  const retry = () => {
    void customer.refetch();
    void jobs.refetch();
  };
  return { customer: customer.data, jobs: jobs.data, state, timeZone, retry };
}
