// Customers who come back (B465): the card on Insights, and its page with the month from the URL.
import { useQuery } from "@tanstack/react-query";
import { useBusinesses } from "../../auth";
import { useOnline, viewAllBusiness } from "../../ui";
import { readReturningCustomers } from "../api";
import { breakdownsView, readOf } from "../breakdowns";
import { insightsQuery, insightsState } from "../insights";
import { useCallAgain } from "./use-call-again";
import type { OwnerPage } from "./use-owner-insights";
import { useUrlMonth } from "./use-url-month";

/** One month's answer; the card and the page share what is held. */
const monthQuery = (businessId: string | null, month: string | null) => ({
  queryKey: ["insights", "returning-customers", businessId, month],
  queryFn: () => readReturningCustomers(insightsQuery(businessId as string, month)),
  staleTime: 0,
});

/** The card on Insights: shown when both reads are back, failed when either did. */
export function useComeBackCard({ businesses, businessId, insights, picked }: OwnerPage) {
  // Also on a month with no job, not on a business that still shows its first jobs.
  const on = businessId !== null && insights !== undefined && insights.firstJobs === null;
  const query = useQuery({ ...monthQuery(businessId, picked), enabled: on });
  const list = useCallAgain(businesses, businessId, on);
  const view = breakdownsView(on ? "ready" : "none", readOf(query));
  const views = [view, list.view];
  const shows = views.includes("error") ? "error" : views.includes("loading") ? "loading" : view;
  return {
    view: shows,
    returning: shows === "ready" ? query.data : undefined,
    callAgain: shows === "ready" ? list.callAgain : undefined,
    /** Asks again only what failed. */
    onRetry: () => {
      if (view === "error") void query.refetch();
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
  const current = useQuery({ ...monthQuery(businessId, null), enabled: on });
  const thisMonth = current.data?.month;
  const isToCome = urlMonth !== null && thisMonth !== undefined && urlMonth > thisMonth;
  const chosen = useQuery({
    ...monthQuery(businessId, urlMonth),
    enabled: on && urlMonth !== null && !isToCome,
  });
  // The API refuses a month to come: as a wrong month in the URL, the current one shows.
  const isRefused = isToCome || readOf(chosen).errorCode === "validation_failed";
  const picked = isRefused ? null : urlMonth;
  const query = picked === null ? current : chosen;
  const state = insightsState(businessId, { ...readOf(query), isEmpty: false, online });
  const returning = state === "error" ? undefined : query.data;
  return {
    businessId,
    state,
    returning,
    picked,
    callAgain: useCallAgain(businesses, businessId, on),
    month: menu(returning?.month ?? picked, current.data?.month),
    onRetry: () => {
      void query.refetch();
    },
  };
}

export type ReturningPage = ReturnType<typeof useReturningCustomers>;
