// Every tech's open fix requests (B196), a page at a time, under `moneyKey`. Asked with the
// balances, again on window focus and when the drawer opens; no polling.
import type { FixRequest } from "@jovi/shared";
import { useInfiniteQuery } from "@tanstack/react-query";
import { moneyKey, readFixRequests } from "../api";

export type QuestionsView = {
  /** Undefined while loading or after a failed read (a 403 or 404 too): nothing shows. */
  asks: FixRequest[] | undefined;
  hasMore: boolean;
  /** The next page failed; the shown asks stay. */
  moreFailed: boolean;
  onMore: () => void;
  onRefresh: () => void;
};

export function useQuestions(businessId: string | null): QuestionsView {
  const query = useInfiniteQuery({
    queryKey: [...moneyKey(businessId ?? ""), "questions"],
    queryFn: ({ pageParam }) => readFixRequests(businessId as string, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: businessId !== null,
  });
  // A failed first or fresh read hides held asks; a failed next page keeps them.
  const failed = query.isLoadingError || query.isRefetchError;
  return {
    asks: failed ? undefined : query.data?.pages.flatMap((page) => page.items),
    hasMore: query.hasNextPage,
    moreFailed: query.isFetchNextPageError && !query.isFetchingNextPage,
    onMore: () => {
      if (!query.isFetchingNextPage) void query.fetchNextPage();
    },
    onRefresh: () => {
      void query.refetch();
    },
  };
}
