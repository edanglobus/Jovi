// What the tech panel reads about the open tech (B469): the balance and today's jobs, each only with
// its action in this business (display only, the API decides), each failing on its own.
import { addDays, businessClock, businessTimeToUtc, type JobsTableRow } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useBusinessDay, useNow } from "../../ui";
import { readBalances, readTechJobs, teamKey } from "../api";
import { type BalancesView, balanceOf } from "../team";

type Part<Value> =
  | { state: "loading" }
  | { state: "failed"; onRetry: () => void }
  | ({ state: "ready" } & Value);
/** null: not theirs to see, so nothing was asked. */
export type BalancePart = Part<{ balanceCents: number }> | null;
export type TodayPart = Part<{
  jobs: JobsTableRow[];
  count: number;
  timeZone: string;
  /** When they were read. */
  readAt: number;
}> | null;

export type TechFacts = { balance: BalancePart; today: TodayPart; timeZone: string | null };

/** Every tech's balance, one read for the rows and the panel, so they never say two amounts. */
export function useBalances(businessId: string | null, actions: readonly string[]): BalancesView {
  const reads = businessId !== null && actions.includes("balance.view_all");
  const query = useQuery({
    queryKey: [...teamKey(businessId), "balances"],
    queryFn: () => readBalances(businessId as string),
    enabled: reads,
    staleTime: 0,
    gcTime: 0,
  });
  const balances = query.data?.balances;
  const byTech = useMemo(
    () => new Map(balances?.map((one) => [one.techId, one.balanceCents])),
    [balances],
  );
  if (!reads) return null;
  // Also after a failed read again: the held amounts may be wrong by now.
  if (query.isError) return { state: "failed", onRetry: () => void query.refetch() };
  return balances ? { state: "ready", byTech } : { state: "loading" };
}

function balancePart(balances: BalancesView, techId: string | null): BalancePart {
  if (balances === null || techId === null) return null;
  if (balances.state !== "ready") return balances;
  return { state: "ready", balanceCents: balanceOf(balances.byTech, techId) };
}

/** From the business's midnight to the next, never the browser's. */
function useToday(businessId: string, techId: string | null) {
  const now = useNow();
  const zone = useBusinessDay(techId === null ? null : businessId);
  const { timeZone } = zone;
  const day = timeZone === null ? null : businessClock(now, timeZone).day;
  const midnight = (of: string) => businessTimeToUtc(of, 0, timeZone as string).toISOString();
  const span = day === null ? null : { from: midnight(day), to: midnight(addDays(day, 1)) };
  const query = useQuery({
    // Under ["jobs"]: every job action reads it again.
    queryKey: ["jobs", "of-tech-today", businessId, techId, span?.from],
    queryFn: () =>
      readTechJobs({ businessId, techId: techId as string, ...(span as NonNullable<typeof span>) }),
    enabled: techId !== null && span !== null,
    staleTime: 0,
    // Names and amounts leave memory with the panel.
    gcTime: 0,
  });
  const part = (): TodayPart => {
    if (techId === null) return null;
    if (zone.zone === "failed") return { state: "failed", onRetry: zone.retry };
    if (query.isError) return { state: "failed", onRetry: () => void query.refetch() };
    if (!query.data || timeZone === null) return { state: "loading" };
    return {
      state: "ready",
      jobs: query.data.items,
      count: query.data.totals.jobs,
      timeZone,
      readAt: query.dataUpdatedAt,
    };
  };
  return { today: part(), timeZone };
}

export function useTechFacts(
  businessId: string | null,
  techId: string | null,
  actions: readonly string[],
  balances: BalancesView,
): TechFacts {
  const mayToday = businessId !== null && actions.includes("job.view_all");
  return {
    balance: balancePart(balances, techId),
    ...useToday(businessId ?? "", mayToday ? techId : null),
  };
}
