// What the tech panel reads about the open tech (B469): the balance and today's jobs, each only with
// its action in this business (display only, the API decides), each failing on its own.
import { addDays, businessClock, businessTimeToUtc, type JobsTableRow } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useBusinessDay, useNow } from "../../ui";
import { readBalances, readTechJobs, teamKey } from "../api";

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

function useBalance(businessId: string, techId: string | null): BalancePart {
  const query = useQuery({
    queryKey: [...teamKey(businessId), "balances", techId],
    queryFn: () => readBalances(businessId),
    enabled: techId !== null,
    staleTime: 0,
    gcTime: 0,
  });
  if (techId === null) return null;
  // Also after a failed read again: the held amount may be wrong by now.
  if (query.isError) return { state: "failed", onRetry: () => void query.refetch() };
  if (!query.data) return { state: "loading" };
  // Left out by the API: the tech has no entries.
  const found = query.data.balances.find((one) => one.techId === techId);
  return { state: "ready", balanceCents: found?.balanceCents ?? 0 };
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
): TechFacts {
  const may = (action: string) => (actions.includes(action) ? techId : null);
  const id = businessId ?? "";
  const balance = useBalance(id, businessId && may("balance.view_all"));
  return { balance, ...useToday(id, businessId && may("job.view_all")) };
}
