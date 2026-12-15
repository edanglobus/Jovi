// The month's breakdowns, asked beside the month's numbers with the same business and month
// (B191). A new business or month is a new ask, so the old breakdowns are never kept.
import { useQuery } from "@tanstack/react-query";
import { codeOf } from "../../../api-failure";
import { readBreakdowns } from "../api";
import { breakdownsQuery, breakdownsView } from "../breakdowns";
import type { InsightsState } from "../insights";

export function useBreakdowns(
  businessId: string | null,
  month: string | null,
  page: InsightsState,
) {
  const query = useQuery({
    queryKey: ["insights", "breakdowns", businessId, month],
    queryFn: () => readBreakdowns(breakdownsQuery(businessId as string, month)),
    enabled: businessId !== null,
    staleTime: 0,
  });
  const errorCode = query.error ? (codeOf(query.error) ?? "internal") : null;
  const view = breakdownsView(page, {
    isPending: query.isPending,
    hasData: query.data !== undefined,
    errorCode,
  });
  return {
    breakdowns: view === "ready" ? query.data : undefined,
    breakdownsView: view,
    onRetryBreakdowns: () => {
      void query.refetch();
    },
  };
}
