// The person's own balance per business on the Money tab (F5, ADR 0010). The API computes it;
// this only picks their row and the words. Spec: agent-os/specs/2026-12-14-1620-close-job-screens
import type { Balance, Cents } from "@jovi/shared";

export { balanceBusinesses, seesOwnOnly } from "@jovi/shared";

export type MyBalance = { kind: "owed_to_you" | "you_owe" | "settled"; cents: Cents };

export function myBalance(balances: readonly Balance[], userId: string): MyBalance {
  const cents = balances.find((row) => row.techId === userId)?.balanceCents ?? 0;
  if (cents > 0) return { kind: "owed_to_you", cents: cents as Cents };
  if (cents < 0) return { kind: "you_owe", cents: -cents as Cents };
  return { kind: "settled", cents: 0 as Cents };
}

export type BalanceState = "loading" | "offline" | "failed" | "ready";

/** Which state a balance card shows. A failed reload keeps the last balance read. */
export function balanceState(query: {
  isPending: boolean;
  hasData: boolean;
  errorCode: string | null;
}): BalanceState {
  if (query.hasData) return "ready";
  if (query.isPending) return "loading";
  return query.errorCode === "service_unavailable" ? "offline" : "failed";
}
