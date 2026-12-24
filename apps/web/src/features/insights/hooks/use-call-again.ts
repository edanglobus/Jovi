// The good customers who went quiet (B465): their own ask, as of today whatever month shows. Never sent
// without `customer.view` in the shown business.
import type { BusinessActions } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { readCallAgain } from "../api";
import { breakdownsView, readOf } from "../breakdowns";

/** `on`: the page shows a business and its numbers. View "none": the list is not for this person. */
export function useCallAgain(businesses: BusinessActions, businessId: string | null, on: boolean) {
  const canSee = businessId !== null && Boolean(businesses[businessId]?.includes("customer.view"));
  const query = useQuery({
    queryKey: ["insights", "call-again", businessId],
    queryFn: () => readCallAgain({ businessId: businessId as string }),
    enabled: on && canSee,
    staleTime: 0,
  });
  const view = breakdownsView(on && canSee ? "ready" : "none", readOf(query));
  return {
    canSee,
    view,
    callAgain: view === "ready" ? query.data : undefined,
    onRetry: () => {
      void query.refetch();
    },
  };
}

export type CallAgainPart = ReturnType<typeof useCallAgain>;
