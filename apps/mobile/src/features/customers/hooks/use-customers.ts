// The customers list, a page at a time, for the typed search (B25). Customers leave memory with
// the screen: names and phones are personal data.
import { type CustomerSearchPage, searchCustomers } from "@jovi/shared";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { customersScreenState } from "../customers";

export function useCustomers(q: string | undefined) {
  const query = useInfiniteQuery({
    queryKey: ["customers", "list", q ?? null],
    queryFn: async ({ pageParam }): Promise<CustomerSearchPage> =>
      valueOrThrow(
        await api.call(searchCustomers, {
          body: {
            limit: 25,
            ...(q === undefined ? {} : { q }),
            ...(pageParam === undefined ? {} : { cursor: pageParam }),
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    gcTime: 0,
  });
  const pages = query.data?.pages;
  const state = customersScreenState({
    isPending: query.isPending,
    hasData: pages !== undefined,
    errorCode: query.error instanceof ApiFailure ? query.error.code : null,
  });
  return {
    query,
    state,
    items: pages?.flatMap((page) => page.items) ?? [],
    total: pages?.[0]?.total ?? 0,
  };
}
