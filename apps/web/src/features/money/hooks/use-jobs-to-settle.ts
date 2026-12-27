// The jobs to settle page's state (B670): the list, the filter, Settle up and what each needs.
// Give the component a `key` of the business: an open Settle up, its note and the filter are of one.
// Asked again on window focus, after every job action, Mark paid and settle-up; no polling.
import { codeOf, isAllSettled, type SettleListSide, settleSideOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useBusinesses } from "../../auth";
import { useBusinessDay, useOnline, useWasRefused, withDay } from "../../ui";
import { jobsToSettleQuery } from "../api";
import { type MoneyState, maySettle, moneyBusiness, moneyState } from "../money";
import { dropOldSquare, useSettle } from "./use-settle";

export function useJobsToSettle() {
  const businesses = useBusinesses();
  const businessId = moneyBusiness(businesses);
  const online = useOnline();
  const day = useBusinessDay(businessId);
  const query = useQuery(jobsToSettleQuery(businessId));
  const wasRefused = useWasRefused(withDay(query, day), businessId);
  const settle = useSettle(businessId);
  const [side, setSide] = useState<SettleListSide>("all");
  const list = wasRefused ? undefined : query.data;

  // The confirm step holds a name and an amount in React state, so a refusal closes it (B566).
  if (wasRefused && (settle.confirming || settle.note)) settle.reset();
  dropOldSquare(settle, (id) => !list?.groups.some((one) => one.techId === id));
  // Gone from the list: settled after all.
  if (settle.missed && list?.groups.every((one) => one.techId !== settle.missed?.techId)) {
    settle.clearMissed();
  }

  const state: MoneyState = moneyState(
    businessId,
    {
      isPending: query.isPending,
      hasData: list !== undefined,
      isEmpty: list !== undefined && isAllSettled(list),
      errorCode: query.error ? (codeOf(query.error) ?? "internal") : null,
      online,
    },
    day.zone,
  );
  return {
    businessId,
    state,
    list: state === "error" || state === "no_access" ? undefined : list,
    timeZone: day.timeZone,
    wasRefused,
    side: list ? settleSideOf(list, side) : side,
    onSide: setSide,
    settle,
    // Display only: the API decides.
    canSettle: maySettle(businesses, businessId),
    canSeeCustomers:
      businessId !== null && (businesses[businessId] ?? []).includes("customer.view"),
    /** Offline nothing can be sent; a list that couldn't reload may hold an old balance. */
    canSend: online && state !== "offline" && state !== "stale",
    onRetry: () => {
      if (day.zone === "failed") day.retry();
      if (day.zone !== "failed" || query.isError) void query.refetch();
    },
  };
}

export type JobsToSettleView = ReturnType<typeof useJobsToSettle>;
