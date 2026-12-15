// One customer's card (B25): the customer, their jobs and totals from the job search, and the
// business time zone for the job dates (the business's, never the phone's).
import { getBusinessDetails, getCustomer, searchJobs } from "@jovi/shared";
import { skipToken, useQuery } from "@tanstack/react-query";
import { ApiFailure, api, useSignedIn, valueOrThrow } from "../../auth";
import { customersScreenState } from "../customers";

/** Most jobs the card reads: one search page (paging the history is out of scope). */
const CARD_JOBS = 100;

export function useCustomer(businessId: string, customerId: string) {
  const canReadBusiness =
    useSignedIn()?.businesses[businessId]?.includes("business.manage") ?? false;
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
  // Only the owner may read the business details; anyone else sees dates in the phone's zone.
  const business = useQuery({
    queryKey: ["businessDetails", businessId],
    queryFn: canReadBusiness
      ? async () =>
          valueOrThrow(await api.call(getBusinessDetails, { params: { businessId } })).business
      : skipToken,
  });
  const failed = customer.error ?? jobs.error;
  const state = customersScreenState({
    isPending: customer.isPending || jobs.isPending,
    hasData: customer.data !== undefined && jobs.data !== undefined,
    errorCode: failed instanceof ApiFailure ? failed.code : null,
  });
  const timeZone =
    business.data?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC";
  const retry = () => {
    void customer.refetch();
    void jobs.refetch();
  };
  return { customer: customer.data, jobs: jobs.data, state, timeZone, retry };
}
