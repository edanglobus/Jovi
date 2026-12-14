// The person's own balance per business on the Money tab (F5, ADR 0010). The API computes it;
// this only picks their row and the words. Spec: agent-os/specs/2026-12-14-1620-close-job-screens
import type { Balance, BusinessActions } from "@jovi/shared";

export type MyBalance = { kind: "owed_to_you" | "you_owe" | "settled"; cents: number };

export function myBalance(balances: readonly Balance[], userId: string): MyBalance {
  const cents = balances.find((row) => row.techId === userId)?.balanceCents ?? 0;
  if (cents > 0) return { kind: "owed_to_you", cents };
  if (cents < 0) return { kind: "you_owe", cents: -cents };
  return { kind: "settled", cents: 0 };
}

/** Businesses where the person may see their own balance, sorted so cards keep their place. */
export const balanceBusinesses = (businesses: BusinessActions): string[] =>
  Object.entries(businesses)
    .filter(([, actions]) => actions.includes("balance.view_own"))
    .map(([id]) => id)
    .sort();
