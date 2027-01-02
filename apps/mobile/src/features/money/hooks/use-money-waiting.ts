// If something in Money waits for the owner (B997), for the dot on More, and what customers still owe.
import { isRefused } from "@jovi/shared";
import { useQueries } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { api, useSignedIn } from "../../auth";
import { useAppActive } from "../../shell";
import { jobsToSettleKey, moneyWaiting, readJobsToSettle } from "../jobs-to-settle";
import { ownerBalanceBusinesses } from "../owner-balances";

const EVERY = 60_000;

export function useMoneyWaiting(isOn: boolean) {
  const ids = ownerBalanceBusinesses(useSignedIn()?.businesses ?? {});
  const isFocused = useIsFocused();
  const isShown = useAppActive() && isFocused && isOn;
  const reads = useQueries({
    queries: ids.map((businessId) => ({
      // Under the list's key, so what changes the list changes the dot.
      queryKey: jobsToSettleKey(businessId),
      queryFn: () => readJobsToSettle((route, input) => api.call(route, input), businessId),
      enabled: isShown,
      staleTime: EVERY,
    })),
  });
  return moneyWaiting(
    reads.flatMap(({ data }) => (data === undefined || isRefused(data) ? [] : [data])),
  );
}
