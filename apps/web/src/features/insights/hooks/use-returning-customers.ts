// Customers who come back (B465): the card on Insights, and its page with the month from the URL.
import { useBusinesses } from "../../auth";
import { useOnline, viewAllBusiness } from "../../ui";
import { readReturningCustomers } from "../api";
import { breakdownsView } from "../breakdowns";
import { insightsQuery, insightsState } from "../insights";
import { useCallAgain } from "./use-call-again";
import type { OwnerPage } from "./use-owner-insights";
import { useRead } from "./use-read";
import { useUrlMonth } from "./use-url-month";

/** One month's answer; the card and the page share what is held. */
const monthQuery = (businessId: string | null, month: string | null) => ({
  queryKey: ["insights", "returning-customers", businessId, month] as const,
  queryFn: () => readReturningCustomers(insightsQuery(businessId as string, month)),
});

/** The card on Insights: shown when both reads are back, failed when either did. */
export function useComeBackCard({ businesses, businessId, insights, picked }: OwnerPage) {
  // Also on a month with no job, not on a business that still shows its first jobs.
  const on = businessId !== null && insights !== undefined && insights.firstJobs === null;
  const query = useRead({ ...monthQuery(businessId, picked), enabled: on });
  const list = useCallAgain(businesses, businessId, on);
  const view = breakdownsView(on ? "ready" : "none", query);
  const views = [view, list.view];
  const shows = views.includes("error") ? "error" : views.includes("loading") ? "loading" : view;
  return {
    view: shows,
    returning: shows === "ready" ? query.data : undefined,
    callAgain: shows === "ready" ? list.callAgain : undefined,
    /** Asks again only what failed. */
    onRetry: () => {
      if (view === "error") query.refetch();
      if (list.view === "error") list.onRetry();
    },
  };
}

/** The page `/insights/customers`. */
export function useReturningCustomers() {
  const businesses = useBusinesses();
  const businessId = viewAllBusiness(businesses, "analytics.view_all");
  const online = useOnline();
  const { picked: urlMonth, menu } = useUrlMonth(businessId, "/insights/customers");
  const on = businessId !== null;
  // The current month's answer too: the menu starts there, whatever month is shown.
  const current = useRead({ ...monthQuery(businessId, null), enabled: on });
  const thisMonth = current.data?.month;
  const isToCome = urlMonth !== null && thisMonth !== undefined && urlMonth > thisMonth;
  const chosen = useRead({
    ...monthQuery(businessId, urlMonth),
    enabled: on && urlMonth !== null && !isToCome,
  });
  // The API refuses a month to come: as a wrong month in the URL, the current one shows.
  const isRefused = isToCome || chosen.errorCode === "validation_failed";
  const picked = isRefused ? null : urlMonth;
  const query = picked === null ? current : chosen;
  const callAgain = useCallAgain(businesses, businessId, on);
  const page = insightsState(businessId, { ...query, isEmpty: false, online });
  const state = page === "ready" && callAgain.isStale ? "stale" : page;
  const returning = state === "error" ? undefined : query.data;
  return {
    businessId,
    state,
    returning,
    picked,
    callAgain,
    month: menu(returning?.month ?? picked, current.data?.month),
    onRetry: () => {
      query.refetch();
      if (callAgain.isStale) callAgain.onRetry();
    },
  };
}

export type ReturningPage = ReturnType<typeof useReturningCustomers>;
