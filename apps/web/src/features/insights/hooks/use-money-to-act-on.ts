// Money to act on (B463): its own ask beside the month's, for the business as of today. Not asked for
// a business that still shows its first jobs.
import { codeOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { readMoneyToActOn } from "../api";
import { breakdownsView } from "../breakdowns";
import type { OwnerPage } from "./use-owner-insights";

export function useMoneyToActOn({ businessId, insights, state, picked }: OwnerPage) {
  const on = businessId !== null && insights !== undefined && insights.firstJobs === null;
  const query = useQuery({
    queryKey: ["insights", "money-to-act-on", businessId],
    queryFn: () => readMoneyToActOn({ businessId: businessId as string }),
    enabled: on,
    staleTime: 0,
  });
  // A month with no job still has money waiting from the ones before.
  const view = breakdownsView(on ? (state === "empty" ? "ready" : state) : "none", {
    isPending: query.isPending,
    hasData: query.data !== undefined,
    errorCode: query.error ? (codeOf(query.error) ?? "internal") : null,
  });
  return {
    view,
    money: view === "ready" ? query.data : undefined,
    /** The page shows an earlier month: these numbers are not of it. */
    earlier: picked !== null && insights?.isRunning === false,
    onRetry: () => {
      void query.refetch();
    },
  };
}
