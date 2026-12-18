// Today's board (and balances, for those who see them all), asked again on each job change
// (Realtime, B122) and on a poll while the tab is visible: 4 s while the watch is not live, 60 s
// while live. Leaving the page stops the queries and the watch.
import { useQuery } from "@tanstack/react-query";
import { useBusinesses } from "../../auth";
import { useOnline, useVisible } from "../../ui";
import { codeOf, readBalances, readBoard } from "../api";
import { cashView, dashboardBusiness, dashboardView, seesAllBalances } from "../dashboard";
import { pollEvery } from "../live";
import { useLiveBoard } from "./use-live-board";

export function useDashboard() {
  const businesses = useBusinesses();
  const businessId = dashboardBusiness(businesses);
  const withBalances = businessId !== null && seesAllBalances(businesses, businessId);
  const visible = useVisible();
  const online = useOnline();
  const status = useLiveBoard(businessId, visible);

  const board = useQuery({
    queryKey: ["dashboard", "board", businessId],
    queryFn: () => readBoard(businessId as string),
    enabled: businessId !== null,
    refetchInterval: (query) =>
      pollEvery({ visible, status, errorCode: codeOf(query.state.error) }),
    staleTime: 0,
    // Tech names leave memory once the dashboard is off screen.
    gcTime: 0,
  });
  const balances = useQuery({
    queryKey: ["dashboard", "balances", businessId],
    queryFn: () => readBalances(businessId as string),
    enabled: withBalances,
    refetchInterval: (query) =>
      pollEvery({ visible, status, errorCode: codeOf(query.state.error) }),
    staleTime: 0,
    gcTime: 0,
  });

  const cash = cashView(withBalances, {
    isPending: balances.isPending,
    data: balances.data,
    errorCode: balances.error ? (codeOf(balances.error) ?? "internal") : null,
  });
  const state = dashboardView({
    businessId,
    board: {
      isPending: board.isPending,
      data: board.data,
      errorCode: board.error ? (codeOf(board.error) ?? "internal") : null,
    },
    cash,
    online,
  });
  const retry = () => {
    void board.refetch();
    if (withBalances) void balances.refetch();
  };
  return {
    board: board.data,
    balances: cash.show === "ready" ? cash.balances : null,
    cashFailed: cash.show === "failed",
    state,
    retry,
  };
}
