// One customer (B25, B507): who they are, and their jobs a page at a time. The two reads fail apart,
// but a refusal of either takes both off the screen. Rules in ../customers-read.ts.
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api } from "../../auth";
import { useBusinessTimeZone } from "../../shell";
import { cardTimeZone, customersScreenState } from "../customers";
import {
  customerCardOptions,
  customerJobsOptions,
  heldAnswer,
  heldRows,
  jobsCount,
} from "../customers-read";
import { useFrontRead } from "./use-front-read";

export function useCustomer(businessId: string, customerId: string) {
  const card = useQuery(customerCardOptions(api.call, businessId, customerId));
  const jobs = useInfiniteQuery(customerJobsOptions(api.call, businessId, customerId));
  // Every member reads the business zone (B164), fresh on open and back in front (B222).
  const businessZone = useBusinessTimeZone(businessId);
  const customer = heldAnswer(card);
  const rows = heldRows(jobs);
  const readAgain = () => {
    void card.refetch();
    void jobs.refetch();
  };
  useFrontRead(readAgain);
  const stateOf = (
    { isPending }: { isPending: boolean },
    held: { data?: object | undefined; errorCode: string | null },
  ) =>
    customersScreenState({
      isPending,
      hasData: held.data !== undefined,
      errorCode: held.errorCode,
    });
  return {
    refused: customer.refused || rows.refused,
    state: stateOf(card, customer),
    customer: customer.data,
    isStale:
      (customer.data !== undefined && customer.errorCode !== null) ||
      (rows.data !== undefined && jobs.isRefetchError),
    jobs: {
      query: jobs,
      state: stateOf(jobs, rows),
      items: rows.data?.items ?? [],
      total: jobsCount(jobs.data, businessId),
    },
    timeZone: cardTimeZone(businessZone, Intl.DateTimeFormat().resolvedOptions().timeZone),
    readAgain,
  };
}
