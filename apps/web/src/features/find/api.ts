// What Find reads: the same searches the lists use. What is typed is a person's name or number, so it goes in the
// body, never in an address, and is forgotten when Find closes.
import {
  FIND_CUSTOMERS_ASKED,
  FIND_JOBS_ASKED,
  searchCustomers,
  searchJobs,
  searchJobsTable,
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

/** Before anything is typed, or when nothing fits. */
const LATEST_ASKED = 3;
const NEEDING_ASKED = 3;

export const latestCustomersQuery = (businessId: string | null) =>
  queryOptions({
    queryKey: ["find", "latest", businessId] as const,
    queryFn:
      businessId === null
        ? skipToken
        : async () =>
            valueOrThrow(
              await getApi().call(searchCustomers, {
                body: { businessId, order: "last_job", limit: LATEST_ASKED },
              }),
            ),
    gcTime: 0,
  });

/** The jobs that need the owner, as the top of Jobs has them. */
export const needingJobsQuery = (businessId: string | null) =>
  queryOptions({
    queryKey: ["find", "needing", businessId] as const,
    queryFn:
      businessId === null
        ? skipToken
        : async () =>
            valueOrThrow(
              await getApi().call(searchJobsTable, {
                body: { businessId, needsYou: true, withUnpaid: true, limit: NEEDING_ASKED },
              }),
            ),
    gcTime: 0,
  });
