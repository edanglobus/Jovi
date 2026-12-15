// The customers page's state (search text, page, open customer) and its queries: the list,
// asked again on each change; the business day, read once for the time zone; and the open
// customer's jobs, a page at a time.
import type { CustomerSearch, JobSearchPage } from "@jovi/shared";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { codeOf } from "../../../api-failure";
import { useBusinesses } from "../../auth";
import { useBusinessDay, useDebouncedSearch, useOnline } from "../../ui";
import { readCustomerJobs, readCustomers } from "../api";
import {
  type CustomersPageState,
  customersBusiness,
  customersState,
  jobsBody,
  searchBody,
} from "../customers";

/** What the drawer shows for the open customer's jobs. */
export type CustomerJobsView = {
  pages: JobSearchPage[];
  /** "more_failed": the shown pages stay, the next page failed. */
  state: "loading" | "error" | "ready" | "more_failed";
  hasMore: boolean;
  onMore: () => void;
  onRetry: () => void;
};

function useCustomerJobs(businessId: string | null, customerId: string | null): CustomerJobsView {
  const query = useInfiniteQuery({
    queryKey: ["customers", "jobs", businessId, customerId],
    queryFn: ({ pageParam }) =>
      readCustomerJobs(
        jobsBody({
          businessId: businessId as string,
          customerId: customerId as string,
          cursor: pageParam,
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: businessId !== null && customerId !== null,
    // Addresses and amounts leave memory with the drawer.
    gcTime: 0,
  });
  const pages = query.data?.pages ?? [];
  return {
    pages,
    state:
      pages.length === 0
        ? query.isError
          ? "error"
          : "loading"
        : query.isFetchNextPageError && !query.isFetchingNextPage
          ? "more_failed"
          : "ready",
    hasMore: query.hasNextPage,
    onMore: () => {
      if (!query.isFetchingNextPage) void query.fetchNextPage();
    },
    onRetry: () => {
      void query.refetch();
    },
  };
}

export function useCustomers() {
  const businessId = customersBusiness(useBusinesses());
  const online = useOnline();
  const day = useBusinessDay(businessId);
  const { timeZone } = day;
  const [search, setSearch] = useState("");
  // The cursor of each page asked so far; page one has none. A new search goes back to page one.
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const toPageOne = useCallback(() => {
    setCursors([undefined]);
    setSelectedId(null);
  }, []);
  const { asked: q, setAsked } = useDebouncedSearch(search, toPageOne);
  // A new business starts clean, set during render so no list asks B with A's cursor.
  const [shownBusiness, setShownBusiness] = useState(businessId);
  if (shownBusiness !== businessId) {
    setShownBusiness(businessId);
    setSearch("");
    setAsked(undefined);
    toPageOne();
  }
  const cursor = cursors.at(-1);
  // The list waits for the time zone, so rows never show a date in the wrong zone.
  const body =
    businessId === null || timeZone === null ? null : searchBody({ businessId, q, cursor });

  const query = useQuery({
    queryKey: ["customers", "search", body],
    queryFn: () => readCustomers(body as CustomerSearch),
    enabled: body !== null,
    staleTime: 0,
    // The held page stays while the next one loads, but never another business's rows.
    placeholderData: (previous, previousQuery) =>
      (previousQuery?.queryKey[2] as CustomerSearch | null | undefined)?.businessId === businessId
        ? previous
        : undefined,
    gcTime: 0,
  });
  const jobs = useCustomerJobs(businessId, selectedId);

  const state: CustomersPageState =
    businessId === null
      ? "no_access"
      : customersState(
          {
            isPending: query.isPending,
            hasData: query.data !== undefined,
            isEmpty: query.data !== undefined && query.data.items.length === 0,
            errorCode: query.error ? (codeOf(query.error) ?? "internal") : null,
            online,
          },
          day.zone,
        );

  return {
    page: query.data,
    state,
    // Null until the business day is read; nothing with a date shows before then.
    timeZone,
    search,
    pageNumber: cursors.length,
    selectedId,
    jobs,
    onSearch: setSearch,
    onSelect: setSelectedId,
    onCloseCustomer: () => setSelectedId(null),
    onBack: () => {
      setSelectedId(null);
      setCursors((all) => (all.length > 1 ? all.slice(0, -1) : all));
    },
    onAhead: () => {
      const nextCursor = query.data?.nextCursor;
      if (!nextCursor) return;
      setSelectedId(null);
      setCursors((all) => [...all, nextCursor]);
    },
    onRetry: () => {
      if (day.zone === "failed") day.retry();
      else void query.refetch();
    },
  };
}
