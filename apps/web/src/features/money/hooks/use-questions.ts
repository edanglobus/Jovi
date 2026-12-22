// Every tech's open fix requests (B196), a page at a time, under `moneyKey`. Asked with the
// balances, again on window focus and when the drawer opens; no polling.
import type { FixRequest } from "@jovi/shared";
import { useInfiniteQuery } from "@tanstack/react-query";
import { moneyKey, readFixRequests } from "../api";
import { readEnded } from "./read-ended";

export type QuestionsView = {
  /** Undefined while loading or after a failed read (a 403 or 404 too): nothing shows. */
  asks: FixRequest[] | undefined;
  /** A read runs: the first, a fresh one or Try again. */
  loading: boolean;
  /** This visit's own read has ended, well or not, and none runs or waits. */
  settled: boolean;
  /** The first or fresh read failed and no read runs now (B214). */
  failed: boolean;
  hasMore: boolean;
  /** The next page failed; the shown asks stay. */
  moreFailed: boolean;
  onMore: () => void;
  onRefresh: () => void;
  /** Try again after a failed read. */
  onRetry: () => void;
};

export function useQuestions(businessId: string | null): QuestionsView {
  const query = useInfiniteQuery({
    queryKey: [...moneyKey(businessId ?? ""), "questions"],
    queryFn: ({ pageParam }) => readFixRequests(businessId as string, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: businessId !== null,
  });
  // A failed first or fresh read hides held asks, also while Try again runs; a failed next
  // page keeps them.
  const failedRead = query.isLoadingError || query.isRefetchError;
  const refetch = () => {
    void query.refetch();
  };
  return {
    asks: failedRead ? undefined : query.data?.pages.flatMap((page) => page.items),
    loading: query.isFetching && !query.isFetchingNextPage,
    settled: readEnded(query),
    failed: failedRead && !query.isFetching,
    hasMore: query.hasNextPage,
    moreFailed: query.isFetchNextPageError && !query.isFetchingNextPage,
    onMore: () => {
      if (!query.isFetchingNextPage) void query.fetchNextPage();
    },
    onRefresh: refetch,
    onRetry: refetch,
  };
}
