// The reads of the customers list and of one customer (B507). Plain TS: what is asked, what a refusal
// takes away, and pages as one list. Spec: agent-os/specs/2026-12-24-0400-phone-customers-v4
import {
  type ApiClient,
  type ApiResult,
  type CustomerCard,
  type CustomerListItem,
  type CustomerSearchPage,
  codeOf,
  getCustomer,
  isGoneCode,
  type JobListItem,
  type JobSearchPage,
  searchCustomers,
  searchJobs,
  valueOrThrow,
} from "@jovi/shared";
import {
  type InfiniteData,
  infiniteQueryOptions,
  queryOptions,
  replaceEqualDeep,
} from "@tanstack/react-query";
import { searchTerm } from "./customers";

type Call = ApiClient["call"];

const PAGE_SIZE = 25;

/**
 * The access is gone, or the customer is. An answer, not an error: TanStack Query keeps the last data
 * under an error, so names would come back when the next read gets no answer.
 */
export interface Refused {
  refused: string;
}
const isRefused = (answer: object | undefined): answer is Refused =>
  answer !== undefined && "refused" in answer;

function orRefused<T>(result: ApiResult<T>): T | Refused {
  if (!result.ok && isGoneCode(result.error.code)) return { refused: result.error.code };
  return valueOrThrow(result);
}

/** A refused page takes the pages before it out of memory too; a later read starts at page one. */
function keepAllowed(held: unknown, read: unknown): unknown {
  const { pages } = read as InfiniteData<object>;
  const refused = pages.find(isRefused);
  return replaceEqualDeep(held, refused ? { pages: [refused], pageParams: [undefined] } : read);
}

const paging = {
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (last: { nextCursor: string | null } | Refused) =>
    isRefused(last) ? undefined : (last.nextCursor ?? undefined),
  // Runs on every answer before it is kept.
  structuralSharing: keepAllowed,
};

/** Read again each time it shows, and names and phones leave memory with the screen. */
const FRESH = { staleTime: 0, gcTime: 0 } as const;

/** Every read of this feature starts with this key. */
export const CUSTOMERS_KEY = ["customers"] as const;

export const customerListOptions = (call: Call, q: string | undefined) =>
  infiniteQueryOptions({
    queryKey: [...CUSTOMERS_KEY, "list", q ?? null],
    queryFn: async ({ pageParam: cursor }): Promise<CustomerSearchPage | Refused> => {
      const term = searchTerm(q ?? "");
      // No businessId: one list over every business the person sees customers in.
      const body = { limit: PAGE_SIZE, ...(term && { q: term }), ...(cursor && { cursor }) };
      return orRefused(await call(searchCustomers, { body }));
    },
    ...paging,
    ...FRESH,
  });

export const customerCardKey = (businessId: string, customerId: string) =>
  [...CUSTOMERS_KEY, "card", businessId, customerId] as const;

export const customerCardOptions = (call: Call, businessId: string, customerId: string) =>
  queryOptions({
    queryKey: customerCardKey(businessId, customerId),
    queryFn: async (): Promise<CustomerCard | Refused> => {
      const input = { params: { customerId }, query: { businessId } };
      const answer = orRefused(await call(getCustomer, input));
      return isRefused(answer) ? answer : answer.customer;
    },
    ...FRESH,
  });

export const customerJobsOptions = (call: Call, businessId: string, customerId: string) =>
  infiniteQueryOptions({
    queryKey: [...CUSTOMERS_KEY, "jobs", businessId, customerId],
    queryFn: async ({ pageParam: cursor }): Promise<JobSearchPage | Refused> => {
      const body = { businessId, customerId, limit: PAGE_SIZE, ...(cursor && { cursor }) };
      return orRefused(await call(searchJobs, { body }));
    },
    ...paging,
    ...FRESH,
  });

interface ReadState<Data> {
  data: Data | undefined;
  error: Error | null;
}

const errorCodeOf = (error: Error | null): string | null =>
  error && (codeOf(error) ?? "internal_error");

/** One answer as the screens see it: the data, or that it was refused. */
export function heldAnswer<T extends object>({ data, error }: ReadState<T | Refused>) {
  const errorCode = errorCodeOf(error);
  return isRefused(data)
    ? { data: undefined, refused: true, errorCode }
    : { data, refused: false, errorCode };
}

interface RowsPage<Row> {
  items: Row[];
  total?: number;
}

/** A row can be on two pages when something changed between the reads: it shows once. */
function oneList<Row extends { id: string }>(pages: readonly RowsPage<Row>[]) {
  const rows = new Map<string, Row>();
  for (const row of pages.flatMap((page) => page.items)) {
    if (!rows.has(row.id)) rows.set(row.id, row);
  }
  return { items: [...rows.values()], total: pages.at(-1)?.total ?? 0 };
}

/** The pages read so far as one list. One refused page refuses them all. */
export function heldRows<Row extends CustomerListItem | JobListItem>({
  data,
  error,
}: ReadState<InfiniteData<RowsPage<Row> | Refused>>) {
  const pages = data?.pages ?? [];
  const allowed = pages.filter((page): page is RowsPage<Row> => !isRefused(page));
  const refused = allowed.length < pages.length;
  return {
    data: data && !refused ? oneList(allowed) : undefined,
    refused,
    errorCode: errorCodeOf(error),
  };
}
