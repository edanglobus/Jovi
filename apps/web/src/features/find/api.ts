// What Find reads: the same searches the lists use. What is typed is a person's name or number, so it goes in the
// body, never in an address, and is forgotten when Find closes.
import {
  FIND_CUSTOMERS_ASKED,
  FIND_JOBS_ASKED,
  searchCustomers,
  searchJobs,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { getApi } from "../../api";

/** `q` null: too little typed, or not allowed. */
export const findJobsQuery = (businessId: string, q: string | null) =>
  queryOptions({
    queryKey: ["find", "jobs", businessId, q] as const,
    queryFn:
      q === null
        ? skipToken
        : async () =>
            valueOrThrow(
              await getApi().call(searchJobs, { body: { businessId, q, limit: FIND_JOBS_ASKED } }),
            ),
    gcTime: 0,
  });

export const findCustomersQuery = (businessId: string, q: string | null) =>
  queryOptions({
    queryKey: ["find", "customers", businessId, q] as const,
    queryFn:
      q === null
        ? skipToken
        : async () =>
            valueOrThrow(
              await getApi().call(searchCustomers, {
                body: { businessId, q, limit: FIND_CUSTOMERS_ASKED },
              }),
            ),
    gcTime: 0,
  });
