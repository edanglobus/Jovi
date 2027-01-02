// Money of an owner who works alone (B1018): whether there is anybody to settle with, and what customers paid.
import { hasNobodyToSettle, isRefused, type PaidRead, readMoneyPaid } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { api, useSignedIn } from "../../auth";
import { businessTimeZoneQuery, useTechsToday } from "../../shell";
import { askAll } from "../ask-balances";
import { jobsToSettleKey } from "../jobs-to-settle";
import { balancesKey } from "../owner-balances";

const NO_BUSINESS = "";

/** False until the techs and the balances are read: the page is then as for a team. Null: no one business. */
export function useNobodyToSettle(businessId: string | null): boolean {
  const me = useSignedIn()?.userId ?? null;
  const enabled = businessId !== null;
  const id = businessId ?? NO_BUSINESS;
  const zone = useQuery({ ...businessTimeZoneQuery(id), enabled }).data;
  const techs = useTechsToday(id, enabled ? zone : undefined);
  const { data } = useQuery({ queryKey: balancesKey(id), queryFn: () => askAll(id), enabled });
  if (!techs || !data || isRefused(data)) return false;
  return hasNobodyToSettle(techs, data, me);
}

/** Read again each time the page shows, as a job can be closed anywhere. */
export function useMoneyPaid(
  businessId: string,
  timeZone: string | undefined,
  isAlone: boolean,
): PaidRead {
  const enabled = isAlone && timeZone !== undefined;
  const { data, isError, refetch } = useQuery({
    // Under the jobs to settle: Mark paid reads both again.
    queryKey: [...jobsToSettleKey(businessId), "paid"],
    enabled,
    queryFn: () =>
      readMoneyPaid(api.call, { businessId, timeZone: timeZone ?? "UTC", now: new Date() }),
  });
  useFocusEffect(
    useCallback(() => {
      if (enabled) void refetch();
    }, [enabled, refetch]),
  );
  return { data, onRetry: isError && !data ? () => void refetch() : null };
}
