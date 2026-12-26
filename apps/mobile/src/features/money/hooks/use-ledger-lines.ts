// The tech's ledger lines in one business, a page at a time (F5, B91). Read again each time the
// Money tab shows, like the balance, so a close or a settle-up shows at once.
import { isRefused, orRefused, pagesOrRefused, type Refused } from "@jovi/shared";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect } from "react";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { refuseLists } from "../../shell";
import {
  askLinesPage,
  type LinesPage,
  ledgerLinesKey,
  linesView,
  nextLinesCursor,
} from "../ledger-lines";

export function useLedgerLines(businessId: string, techId: string) {
  const query = useInfiniteQuery({
    queryKey: ledgerLinesKey(businessId, techId),
    queryFn: ({ pageParam }): Promise<LinesPage | Refused> =>
      orRefused(async () =>
        valueOrThrow(
          await askLinesPage((route, input) => api.call(route, input), {
            businessId,
            techId,
            cursor: pageParam,
          }),
        ),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextLinesCursor,
  });
  const read = pagesOrRefused(query.data?.pages);
  const refusedCode = isRefused(read) ? read.refused : null;
  const client = useQueryClient();
  // Every tech has their own copy of the lines, so one refusal takes them all (B731).
  useEffect(() => {
    if (refusedCode) void refuseLists(client, ["ledgerLines", businessId], refusedCode);
  }, [client, businessId, refusedCode]);
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  const errorCode = query.error instanceof ApiFailure ? query.error.code : null;
  const view = linesView({
    pages: query.data?.pages,
    isPending: query.isPending,
    errorCode,
    isFetchNextPageError: query.isFetchNextPageError,
  });
  return { query, view };
}
