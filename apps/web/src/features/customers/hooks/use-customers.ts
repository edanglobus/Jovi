// The customers page's state (search text, page, open customer) and its queries: the list,
// asked again on each change; the business day, read once for the time zone; and the open
// customer's jobs, a page at a time. B255: `?customer=<id>` (the job drawer's Open) opens that
// customer's drawer, from the shown page or from getCustomer; closing drops it from the URL.
import type { CustomerSearch, CustomerSearchPage, JobSearchPage } from "@jovi/shared";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { codeOf } from "../../../api-failure";
import { useBusinesses } from "../../auth";
import { useBusinessDay, useDebouncedSearch, useOnline } from "../../ui";
import { readCustomer, readCustomerJobs, readCustomers } from "../api";
import {
  type CustomersPageState,
  customersBusiness,
  customersSearch,
  customersState,
  type DrawerCustomer,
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

/** The open customer's id, first from `?customer=<id>`; closing drops it from the URL (B255). */
function useUrlCustomer() {
  const urlCustomer =
    customersSearch(useSearch({ strict: false }) as Record<string, unknown>).customer ?? null;
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState<string | null>(urlCustomer);
  // A new `customer` in the URL opens that customer, set during render like the business reset.
  const [shownUrl, setShownUrl] = useState(urlCustomer);
  if (shownUrl !== urlCustomer) {
    setShownUrl(urlCustomer);
    if (urlCustomer !== null) setSelectedId(urlCustomer);
  }
  const closeCustomer = () => {
    setSelectedId(null);
    if (urlCustomer !== null) void navigate({ to: "/customers", search: {}, replace: true });
  };
  return { selectedId, setSelectedId, closeCustomer };
}

/** The open customer: the shown page's row, else getCustomer's answer; `gone` after a 404. */
function useOpenCustomer(
  businessId: string | null,
  page: CustomerSearchPage | undefined,
  selectedId: string | null,
): { open: DrawerCustomer | undefined; gone: boolean } {
  const onPage = page?.items.find((customer) => customer.id === selectedId);
  // Not on the shown page (opened from the URL): asked once on its own.
  const single = useQuery({
    queryKey: ["customers", "one", businessId, selectedId],
    queryFn: () => readCustomer(businessId as string, selectedId as string),
    enabled: businessId !== null && selectedId !== null && page !== undefined && !onPage,
    retry: false,
    gcTime: 0,
  });
  if (onPage) return { open: onPage, gone: false };
  return {
    open: single.data?.id === selectedId ? single.data : undefined,
    gone: single.isError && codeOf(single.error) === "not_found",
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
  const { selectedId, setSelectedId, closeCustomer } = useUrlCustomer();
  const toPageOne = useCallback(() => {
    setCursors([undefined]);
    setSelectedId(null);
  }, [setSelectedId]);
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
  const { open, gone } = useOpenCustomer(businessId, query.data, selectedId);
  const jobs = useCustomerJobs(businessId, open?.id ?? null);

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
    customer: open,
    gone,
    jobs,
    onSearch: setSearch,
    onSelect: setSelectedId,
    onCloseCustomer: closeCustomer,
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
