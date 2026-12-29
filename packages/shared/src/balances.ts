// Word-free balance logic both apps use (F5): totals per side, row order, settle side. The API
// computes every balance; this only sums, sorts and picks. Moved down from the phone (B102).
// Spec: agent-os/specs/2026-12-15-0715-web-money
import type { Balance } from "./contract/ledger";
import type { BusinessActions } from "./permissions";

/** Largest amount first, then name; a tech with no name (deleted) after named ties; $0 last. */
export const compareBalances = (a: Balance, b: Balance): number =>
  Math.abs(b.balanceCents) - Math.abs(a.balanceCents) ||
  Number(a.techName == null) - Number(b.techName == null) ||
  (a.techName ?? "").localeCompare(b.techName ?? "");

export type BalanceSide<One extends Balance = Balance> = { cents: number; techs: One[] };

/**
 * Owed to you: techs below 0 (they hold the business's money), shown positive. You owe: techs
 * above 0. Techs on each side come largest first.
 */
export function balanceTotals<One extends Balance>(
  balances: readonly One[],
): {
  owedToYou: BalanceSide<One>;
  youOwe: BalanceSide<One>;
} {
  const side = (techs: One[]): BalanceSide<One> => ({
    cents: techs.reduce((sum, one) => sum + Math.abs(one.balanceCents), 0),
    techs: techs.sort(compareBalances),
  });
  return {
    owedToYou: side(balances.filter((one) => one.balanceCents < 0)),
    youOwe: side(balances.filter((one) => one.balanceCents > 0)),
  };
}

/** Below 0 the owner receives, above 0 the owner pays, at 0 there is nothing to settle. */
export const settleSide = (cents: number): "received" | "paid" | null =>
  cents < 0 ? "received" : cents > 0 ? "paid" : null;

/** True when the person sees their own balance and lines, not everyone's (the owner, B89). */
export const seesOwnOnly = (actions: readonly string[]): boolean =>
  actions.includes("balance.view_own") && !actions.includes("balance.view_all");

/**
 * The person's employers: businesses where they see only their own balance, sorted so cards keep
 * their place. Someone who sees every balance gets the by-tech screen instead (B89).
 */
export const balanceBusinesses = (businesses: BusinessActions): string[] =>
  Object.entries(businesses)
    .filter(([, actions]) => seesOwnOnly(actions))
    .map(([id]) => id)
    .sort();
