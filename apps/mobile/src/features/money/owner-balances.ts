// The owner's Balances on the Money tab (F5, B89): one total, a row per tech, who sees it and who
// may close a week. The API computes every number; this only picks, sorts and words them.
// Spec: agent-os/specs/2026-12-15-0630-owner-balances
import {
  type Balance,
  type BusinessActions,
  balanceTotals,
  type Cents,
  compareBalances,
  formatMoney,
  listBalances,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { balanceState } from "./balance";

export const balancesKey = (businessId: string) => ["balances", businessId] as const;

const money = (cents: number) => formatMoney(cents as Cents);

/** The total card: what techs owe the business, and what the business owes techs. */
export function balancesTotal(balances: readonly Balance[]): {
  owedToYou: string;
  youOwe: string | null;
} {
  const totals = balanceTotals(balances);
  const owed = totals.youOwe.techs;
  const youOweCents = totals.youOwe.cents;
  const [only] = owed;
  const youOwe =
    only === undefined
      ? null
      : owed.length === 1
        ? t("money.owner.youOweOne", {
            name: personName(only.techName),
            amount: money(youOweCents),
          })
        : t("money.owner.youOweMany", { count: owed.length, amount: money(youOweCents) });
  return { owedToYou: money(totals.owedToYou.cents), youOwe };
}

export type BalanceRow = {
  techId: string;
  name: string;
  amount: string;
  label: string;
  cents: number;
};

/** One row per tech with a balance not 0: largest amount first, then name. */
export function balanceRows(balances: readonly Balance[]): BalanceRow[] {
  return balances
    .filter((row) => row.balanceCents !== 0)
    .sort(compareBalances)
    .map((row) => ({
      techId: row.techId,
      name: personName(row.techName),
      amount: money(Math.abs(row.balanceCents)),
      label: t(row.balanceCents < 0 ? "money.owner.owesYou" : "money.owner.youOweThem"),
      cents: row.balanceCents,
    }));
}

export type BalancesView = {
  state: "loading" | "offline" | "failed" | "empty" | "ready";
  rows: BalanceRow[];
  /** The words for a state without rows; null when rows show. */
  message: string | null;
};

/** Which state the Balances block shows. A failed reload keeps the last list. */
export function balancesView(query: {
  balances: readonly Balance[] | undefined;
  isPending: boolean;
  errorCode: string | null;
}): BalancesView {
  const { balances } = query;
  if (balances === undefined) {
    const state = balanceState({ ...query, hasData: false });
    // balanceState never says ready without data; this only narrows the type for the message key.
    const shown = state === "ready" ? "failed" : state;
    return { state: shown, rows: [], message: t(`money.owner.${shown}`) };
  }
  const rows = balanceRows(balances);
  if (rows.length === 0) return { state: "empty", rows, message: t("money.owner.empty") };
  return { state: "ready", rows, message: null };
}

export type TechAsk = { businessId: string; techId: string };

/** Only someone who sees every balance opens another tech's balance and lines. */
export const techScreenAsk = (
  actions: readonly string[],
  businessId: string,
  techId: string,
): TechAsk | null => (actions.includes("balance.view_all") ? { businessId, techId } : null);

/** Asks one business's balances. `call` is `api.call` (a fake in tests). */
export const askBalances = <R>(
  call: (route: typeof listBalances, input: { query: { businessId: string } }) => Promise<R>,
  businessId: string,
): Promise<R> => call(listBalances, { query: { businessId } });

/** Businesses where the person sees every balance, sorted so blocks keep their place. */
export const ownerBalanceBusinesses = (businesses: BusinessActions): string[] =>
  Object.entries(businesses)
    .filter(([, actions]) => actions.includes("balance.view_all"))
    .map(([id]) => id)
    .sort();

/** The tech screen's line over the amount: who owes whom, or all settled. */
export const techBalanceLabel = (cents: number, name: string): string =>
  cents < 0
    ? t("money.owner.techOwes", { name })
    : cents > 0
      ? t("money.owner.youOweTech", { name })
      : t("money.owner.techSettled", { name });

/** Close week shows for someone who settles, and only when there is money to settle. */
export const canCloseWeek = (actions: readonly string[], cents: number): boolean =>
  actions.includes("settlement.manage") && cents !== 0;

export type TechBalanceHead = { title: string; cents: number; row: Balance | null };

/**
 * The tech screen's head (B289). Null while nothing is read, so the state card shows and no
 * name is built. Only a loaded row names the tech; no row means settled, with no title.
 */
export function techBalanceHead(
  balances: readonly Balance[] | undefined,
  techId: string,
): TechBalanceHead | null {
  if (balances === undefined) return null;
  const row = balances.find((one) => one.techId === techId) ?? null;
  if (row === null) return { title: "", cents: 0, row };
  const title = techBalanceLabel(row.balanceCents, personName(row.techName));
  return { title, cents: row.balanceCents, row };
}
