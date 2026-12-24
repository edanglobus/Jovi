// The good customers who went quiet (B465): their own ask, as of today whatever month shows. Never sent
// without `customer.view` in the shown business.
import type { BusinessActions } from "@jovi/shared";
import { readCallAgain } from "../api";
import { breakdownsView } from "../breakdowns";
import { useRead } from "./use-read";

/** `on`: the page shows a business and its numbers. View "none": the list is not for this person. */
export function useCallAgain(businesses: BusinessActions, businessId: string | null, on: boolean) {
  const canSee = businessId !== null && Boolean(businesses[businessId]?.includes("customer.view"));
  const query = useRead({
    queryKey: ["insights", "call-again", businessId],
    queryFn: () => readCallAgain({ businessId: businessId as string }),
    enabled: on && canSee,
  });
  const view = breakdownsView(on && canSee ? "ready" : "none", query);
  return {
    canSee,
    view,
    /** Kept from before: the last try failed. */
    isStale: view === "ready" && query.errorCode !== null,
    callAgain: view === "ready" ? query.data : undefined,
    onRetry: query.refetch,
  };
}

export type CallAgainPart = ReturnType<typeof useCallAgain>;
