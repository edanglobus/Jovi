// The customers page's state (search text, open customer) and its queries: the list, asked again
// on each change and longer by Show more customers; the business day, read once for the time zone; and the open
// customer's jobs, a page at a time. B255: `?customer=<id>` (the job drawer's Open) opens that
// customer's drawer, from the shown page or from getCustomer; closing drops it from the URL.
// B469: a job of theirs opens in the same panel (`openJobId`, never in the URL).
import {
  type CustomerSearch,
  type CustomerSearchPage,
  codeOf,
  isGoneCode,
  type JobSearchPage,
} from "@jovi/shared";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";
import { useBusinesses, useUserId } from "../../auth";
import { useJobPanel } from "../../jobs";
import {
  useBusinessDay,
  useDebouncedSearch,
  useOnline,
  useReturnFocus,
  useWasRefused,
  withDay,
} from "../../ui";
import { readCustomer, readCustomerJobs, readCustomers } from "../api";
import {
  type CustomersPageState,
  customersBusiness,
  customersState,
  type DrawerCustomer,
  heldPage,
  jobsBody,
  searchBody,
  withoutNotes,
} from "../customers";
import { customersSearch } from "../url";
import { useCustomerFilters } from "./use-customer-filters";

/** What the drawer shows for the open customer's jobs. */
export type CustomerJobsView = {
  pages: JobSearchPage[];
  /** When they were last read. */
  readAt: number;
  /** The shown pages stay in "more_failed" (the next page failed) and "stale" (reading them again did). */
  state: "loading" | "error" | "ready" | "more_failed" | "stale";
  hasMore: boolean;
  onMore: () => void;
  onRetry: () => void;
};

function useCustomerJobs(
  businessId: string | null,
  customerId: string | null,
  hidesNotes: boolean,
): CustomerJobsView {
  const query = useInfiniteQuery({
    // Under ["jobs"]: every job action reads it again.
    queryKey: ["jobs", "of-customer", businessId, customerId],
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
    // Addresses, amounts and notes leave memory with the drawer.
    gcTime: 0,
  });
  // Gone, or no longer theirs: what was read before must not stay on screen.
  const refused = isGoneCode(codeOf(query.error));
  const read = query.data?.pages;
  // The same rows until something changes: the open job's panel sets state on a new row object.
  const pages = useMemo(() => {
    const shown = refused ? [] : (read ?? []);
    return hidesNotes ? withoutNotes(shown) : shown;
  }, [refused, read, hidesNotes]);
  const state = (): CustomerJobsView["state"] => {
    if (pages.length === 0) return query.isError ? "error" : "loading";
    if (query.isFetchingNextPage || !query.isError) return "ready";
    return query.isFetchNextPageError ? "more_failed" : "stale";
  };
  return {
    pages,
    readAt: query.dataUpdatedAt,
    state: state(),
    hasMore: query.hasNextPage,
    onMore: () => {
      if (!query.isFetchingNextPage) void query.fetchNextPage();
    },
    onRetry: () => {
      void query.refetch();
    },
  };
}

/** The open customer's id, first from `?customer=<id>`; closing drops it from the URL (B255). Another
 * customer, or none, closes the open job too. */
function useUrlCustomer() {
  const urlCustomer =
    customersSearch(useSearch({ strict: false }) as Record<string, unknown>).customer ?? null;
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState<string | null>(urlCustomer);
  const [openJobId, setOpenJobId] = useState<string | null>(null);
  const select = useCallback((id: string | null) => {
    setSelectedId(id);
    setOpenJobId(null);
  }, []);
  // A new `customer` in the URL opens that customer, set during render like the business reset.
  const [shownUrl, setShownUrl] = useState(urlCustomer);
  if (shownUrl !== urlCustomer) {
    setShownUrl(urlCustomer);
    if (urlCustomer !== null) select(urlCustomer);
  }
  const closeCustomer = () => {
    select(null);
    if (urlCustomer !== null) void navigate({ to: "/customers", search: {}, replace: true });
  };
  return { selectedId, select, closeCustomer, openJobId, setOpenJobId };
}

/** The open customer: a row of the list, else getCustomer's answer; `gone` after a 404. `card` is the
 * answer itself: the rows have no email or properties (B620). */
function useOpenCustomer(
  businessId: string | null,
  page: CustomerSearchPage | undefined,
  selectedId: string | null,
  listRefused: boolean,
) {
  const onPage = page?.items.find((customer) => customer.id === selectedId);
  const single = useQuery({
    queryKey: ["customers", "one", businessId, selectedId],
    queryFn: () => readCustomer(businessId as string, selectedId as string),
    enabled: businessId !== null && selectedId !== null && page !== undefined,
    retry: false,
    gcTime: 0,
  });
  // Their row can still be in the list. Not by the error: a new try clears it.
  const cardRefused = useWasRefused(single, selectedId);
  const code = single.isError ? codeOf(single.error) : null;
  const refused = listRefused || (!onPage && isGoneCode(code));
  const card = !isGoneCode(code) && single.data?.id === selectedId ? single.data : undefined;
  const read = onPage ?? card;
  // A new job can move them to a page not loaded yet: they stay open while they are asked for on their own.
  const [held, setHeld] = useState<DrawerCustomer | undefined>(undefined);
  const open = refused ? undefined : (read ?? (held?.id === selectedId ? held : undefined));
  if (open !== held) setHeld(open);
  // Refused is not a failure to try again: the list says that itself.
  const retryCard =
    single.isError && !card && !isGoneCode(code) ? () => void single.refetch() : undefined;
  return { open, card, cardRefused, retryCard, gone: !onPage && code === "not_found" };
}

export function useCustomers(isNewLook = false) {
  const queryClient = useQueryClient();
  const businesses = useBusinesses();
  const businessId = customersBusiness(businesses);
  const may = (action: "customer.edit" | "job.create") =>
    (businesses[businessId ?? ""] ?? []).includes(action);
  const online = useOnline();
  const day = useBusinessDay(businessId);
  const { timeZone } = day;
  const [search, setSearch] = useState("");
  const { selectedId, select, closeCustomer, openJobId, setOpenJobId } = useUrlCustomer();
  const focus = useReturnFocus(selectedId);
  // Another search is another list, from its page one.
  const closePanel = useCallback(() => select(null), [select]);
  const { asked: q, setAsked } = useDebouncedSearch(search, closePanel);
  const { reset: resetFilters, ...filters } = useCustomerFilters({
    businessId,
    timeZone,
    me: useUserId(),
    isNewLook,
    onChange: closePanel,
  });
  // A new business starts clean, set during render so no list asks B with A's cursor.
  const [shownBusiness, setShownBusiness] = useState(businessId);
  if (shownBusiness !== businessId) {
    setShownBusiness(businessId);
    setSearch("");
    setAsked(undefined);
    resetFilters();
    closePanel();
  }
  // The list waits for the time zone, so rows never show a date in the wrong zone.
  const body =
    businessId === null || timeZone === null
      ? null
      : searchBody({ businessId, q, cursor: undefined, mix: filters.mix });

  const query = useInfiniteQuery({
    queryKey: ["customers", "search", body],
    queryFn: ({ pageParam }) =>
      readCustomers({ ...(body as CustomerSearch), ...(pageParam && { cursor: pageParam }) }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: body !== null,
    staleTime: 0,
    // The held rows stay while another search loads, but never another business's rows.
    placeholderData: (previous, previousQuery) =>
      (previousQuery?.queryKey[2] as CustomerSearch | null | undefined)?.businessId === businessId
        ? previous
        : undefined,
    gcTime: 0,
  });
  // Once refused, the rows of the search before don't stand in for the next answer.
  const wasRefused = useWasRefused(withDay(query, day), businessId);
  const pages = wasRefused ? undefined : query.data?.pages;
  const page = useMemo(() => heldPage(pages ?? []), [pages]);
  const { open, card, cardRefused, retryCard, gone } = useOpenCustomer(
    businessId,
    page,
    selectedId,
    wasRefused,
  );
  const jobs = useCustomerJobs(businessId, open?.id ?? null, cardRefused);

  const state: CustomersPageState =
    businessId === null
      ? "no_access"
      : customersState(
          {
            isPending: page === undefined,
            hasData: page !== undefined,
            isEmpty: page?.items.length === 0,
            errorCode: query.error ? (codeOf(query.error) ?? "internal") : null,
            online,
          },
          day.zone,
        );

  // The person is gone or no longer theirs to see: so is their job.
  if (openJobId !== null && (state === "error" || open === undefined)) setOpenJobId(null);
  const job = useJobPanel({
    businessId,
    selectedId: openJobId,
    listed: jobs.pages.flatMap((page) => page.items).find((one) => one.id === openJobId),
    listedAt: jobs.readAt,
    timeZone,
  });
  /** The job may have changed what they spent and their last job. */
  const readAgain = () => {
    if (openJobId !== null) void queryClient.invalidateQueries({ queryKey: ["customers"] });
  };

  return {
    page,
    state,
    // Only an answer to no search says there is none at all.
    isNew:
      page?.items.length === 0 &&
      q === undefined &&
      search === "" &&
      !filters.isOn &&
      !query.isPlaceholderData,
    // Null until the business day is read; nothing with a date shows before then.
    timeZone,
    search,
    filters,
    selectedId,
    customer: open,
    gone,
    jobs,
    onSearch: setSearch,
    card,
    onRetryCard: retryCard,
    canEdit: may("customer.edit"),
    canAddJob: may("job.create"),
    job,
    openJobId,
    returnTo: focus.returnTo,
    onSelect: (id: string) => {
      readAgain();
      focus.remember(id);
      select(id);
    },
    onCloseCustomer: () => {
      readAgain();
      focus.closing();
      closeCustomer();
    },
    onOpenJob: setOpenJobId,
    onLeaveJob: () => {
      readAgain();
      setOpenJobId(null);
    },
    // A reload counts too: a page added in the middle of it would stop it.
    isLoadingMore: query.isFetching,
    onMore: () => {
      if (!query.isFetching) void query.fetchNextPage({ cancelRefetch: false });
    },
    onRetry: () => {
      if (day.zone === "failed") day.retry();
      // Only the next page failed: ask for it again. After a 403 or 404 everything is read again.
      else if (query.isFetchNextPageError && state !== "error") void query.fetchNextPage();
      else void query.refetch();
    },
  };
}
