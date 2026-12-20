// Today's board (and balances, for those who see them all), asked again on each job change
// (Realtime, B122) and on a poll while the tab is visible: 4 s while the watch is not live, 60 s
// while live. Leaving the page stops the queries and the watch. While the board is empty, a
// one-job search on the same poll says whether the business has any job (B286, new owner home).
import { useQuery } from "@tanstack/react-query";
import { useBusinesses } from "../../auth";
import { useOnline, useVisible } from "../../ui";
import { codeOf, hasAnyJob, readBalances, readBoard } from "../api";
import {
  canCreateHere,
  cashView,
  dashboardBusiness,
  dashboardView,
  isNewOwnerHome,
  seesAllBalances,
} from "../dashboard";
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
  // A hint only: pending or failed leaves the usual Empty frame, never an error.
  const anyJob = useQuery({
    queryKey: ["dashboard", "any-job", businessId],
    queryFn: () => hasAnyJob(businessId as string),
    enabled: state === "empty" && canCreateHere(businesses, businessId),
    refetchInterval: () => pollEvery({ visible, status, errorCode: codeOf(board.error) }),
    staleTime: 0,
    gcTime: 0,
  });
  const newOwner = isNewOwnerHome({
    state,
    businesses,
    businessId,
    anyJob: anyJob.status === "success" ? anyJob.data : undefined,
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
    newOwner,
    retry,
  };
}
