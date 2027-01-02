// The customers list for one search, a page at a time (B25, B507). Rules in ../customers-read.ts.
import type { CustomerMix } from "@jovi/shared";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api } from "../../auth";
import { useBusinessTimeZones } from "../../shell";
import { customersScreenState } from "../customers";
import { customerListOptions, heldRows } from "../customers-read";
import { useFrontRead } from "./use-front-read";

export function useCustomers(q: string | undefined, mix?: CustomerMix) {
  const query = useInfiniteQuery(customerListOptions(api.call, q, mix));
  const { data, refused, errorCode } = heldRows(query);
  const items = data?.items ?? [];
  const timeZones = useBusinessTimeZones([...new Set(items.map((item) => item.businessId))]);
  useFrontRead(() => void query.refetch());
  return {
    query,
    refused,
    state: customersScreenState({
      isPending: query.isPending,
      hasData: data !== undefined,
      errorCode,
    }),
    isStale: data !== undefined && query.isRefetchError,
    /** The whole list is empty, as answered: not the rows a question before left here. */
    hasNobody: items.length === 0 && q === undefined && !query.isPlaceholderData,
    items,
    total: data?.total ?? 0,
    timeZones,
  };
}
