// The Money tab (F5): its parts in order, the owner's total and a row per tech with Settle up, who
// sees it and who may settle (B89, B381). The API computes every number; this only picks, sorts
// and words them. Spec: agent-os/specs/2026-12-15-0630-owner-balances, 2026-12-23-1433-phone-money-v4
import {
  type Balance,
  type BusinessActions,
  balanceTotals,
  businessClock,
  type Cents,
  compareBalances,
  DEFAULT_LOCALE,
  formatDay,
  formatMoney,
  isRefused,
  type JobsToSettle,
  type ListedBalance,
  listBalances,
  type MoneyPaid,
  moneyNow,
  oweLine,
  type Refused,
  shortNames,
  unpaidJobs,
  weekdayName,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { balanceBusinesses, balanceState } from "./balance";

export const balancesKey = (businessId: string) => ["balances", businessId] as const;

export const money = (cents: number) => formatMoney(cents as Cents);
/** "$176", "$834.75": beside a button there is no room for zeros. */
const inWords = (cents: number) =>
  formatMoney(Math.abs(cents) as Cents, undefined, undefined, { trimZeroCents: true });

type Named = { techId: string | null; techName: string | null };

/** First names, for words with an amount beside them; "Mike R." when two techs share one. */
export function firstNames(techs: readonly Named[]): (tech: Named) => string {
  const names = shortNames(
    techs.map(({ techId, techName }) => ({ id: techId ?? "", name: techName ?? "" })),
  );
  return ({ techId, techName }) => names.get(techId ?? "") || personName(techName);
}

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
            name: firstNames(balances)(only),
            amount: money(youOweCents),
          })
        : t("money.owner.youOweMany", { count: owed.length, amount: money(youOweCents) });
  return { owedToYou: money(totals.owedToYou.cents), youOwe };
}

/** What the rows need besides the balances. Without it: no Settle up and no days. */
export type BalancesLook = {
  /** The person's actions in this business. */
  actions: readonly string[];
  /** The business time zone; undefined until it is read, and no day shows: UTC's could be wrong. */
  timeZone: string | undefined;
  /** The person reading. */
  me?: string | undefined;
};

export type BalanceRow = {
  techId: string;
  name: string;
  amount: string;
  /** "Dani owes $310.00", "You owe Carlos $63.00" or "All settled with Sara". */
  title: string;
  /** `title` with the whole name, for a screen reader. */
  spoken: string;
  /** "6 jobs since Fri, Dec 18"; null when there is nothing to say. */
  line: string | null;
  /** The Settle up button, for someone who settles and a balance not 0. */
  settle: { label: string; spoken: string } | null;
};

function rowTitle(cents: number, name: string, amount: string): string {
  if (cents < 0) return t("money.owner.techOwesAmount", { name, amount });
  if (cents > 0) return t("money.owner.youOweOne", { name, amount });
  return t("money.owner.techSettled", { name });
}

function rowLine({ jobs, settledAt }: ListedBalance, timeZone: string | undefined): string | null {
  const day =
    settledAt === null || timeZone === undefined
      ? null
      : formatDay(businessClock(new Date(settledAt), timeZone).day, DEFAULT_LOCALE);
  if (jobs > 0) {
    return day === null
      ? t("money.owner.jobs", { count: jobs })
      : t("money.owner.jobsSince", { count: jobs, day });
  }
  return day === null ? null : t("money.owner.lastSettled", { day });
}

/**
 * One row per tech: largest amount first, then name; techs at 0 come last. An owner's own jobs have no
 * split, so their row shows only for money still open from before.
 */
export function balanceRows(balances: readonly ListedBalance[], look?: BalancesLook): BalanceRow[] {
  const others = balances.filter((row) => row.techId !== look?.me || row.balanceCents !== 0);
  const first = firstNames(balances);
  return others.sort(compareBalances).map((row) => {
    const name = personName(row.techName);
    const amount = money(Math.abs(row.balanceCents));
    return {
      techId: row.techId,
      name,
      amount,
      title: rowTitle(row.balanceCents, first(row), inWords(row.balanceCents)),
      spoken: rowTitle(row.balanceCents, name, inWords(row.balanceCents)),
      line: rowLine(row, look?.timeZone),
      settle: canCloseWeek(look?.actions ?? [], row.balanceCents)
        ? { label: t("money.owner.settleUp"), spoken: t("money.owner.settleUpWith", { name }) }
        : null,
    };
  });
}

/** "Dani owes $310": one tech's balance on their own page (B914). Who has no money yet is settled. */
export function techMoneyTitle(balances: readonly ListedBalance[], tech: Named): string {
  const cents = balances.find(({ techId }) => techId === tech.techId)?.balanceCents ?? 0;
  const known = balances.some(({ techId }) => techId === tech.techId);
  const name = firstNames(known ? balances : [...balances, tech])(tech);
  return rowTitle(cents, name, inWords(cents));
}

export type OwesRow = {
  techId: string;
  /** In full, for the picture. */
  name: string;
  /** "Mike"; "Mike R." when two share it. */
  title: string;
  line: string | undefined;
  /** None when it is settled. */
  amount: string | undefined;
  /** The Settle button; null for who may not, and on $0.00. */
  settle: { label: string; spoken: string } | null;
};

/** One row per tech in the new look, the largest amount first and who is settled last: each says who owes (B958). */
export function techRows(balances: readonly ListedBalance[], look: BalancesLook): OwesRow[] {
  const first = firstNames(balances);
  const byId = new Map(balances.map((one) => [one.techId, one]));
  return balanceRows(balances, look).map((row) => {
    const { balanceCents: cents = 0, jobs = 0 } = byId.get(row.techId) ?? {};
    return {
      techId: row.techId,
      name: row.name,
      title: first({ techId: row.techId, techName: row.name }),
      line: openLine(cents, jobs) ?? row.line ?? t("money.settled"),
      amount: cents === 0 ? undefined : row.amount,
      settle: row.settle && { label: t("money.settle.short"), spoken: row.settle.spoken },
    };
  });
}

/** "7 jobs, owes you"; only who owes when no job is behind it, null for $0.00. */
function openLine(cents: number, jobs: number): string | null {
  if (cents === 0) return null;
  const side = cents < 0 ? "owesYou" : "youOwe";
  return jobs === 0
    ? t(`money.owner.${side}`)
    : t(`money.row.${side}`, { jobs: t("money.owner.jobs", { count: jobs }) });
}

/** The blue bar of Money and the numbers under it (B958, picture 27). What is not read or theirs to see is left out. */
export function moneyBar(
  balances: readonly ListedBalance[],
  list: JobsToSettle | undefined,
  settleDay: string | null,
): { title: string; line: string | undefined; numbers: { label: string; value: string }[] } {
  const now = moneyNow(balances, list);
  const amounts = {
    techsOwe: now.techsOweCents,
    youOwe: now.youOweCents,
    customersOwe: now.customersOweCents ?? 0,
    settled: 0,
  };
  return {
    title: t(`money.bar.${now.says}`, { amount: money(amounts[now.says]) }),
    line: settleDay ?? undefined,
    numbers: [
      { label: t("money.owner.youOwe"), value: inWords(now.youOweCents) },
      ...(now.customersOweCents === null
        ? []
        : [{ label: t("money.bar.notPaid"), value: inWords(now.customersOweCents) }]),
      ...(now.jobsToSettle === null
        ? []
        : [
            {
              label: t("money.bar.toSettle"),
              value: t("money.owner.jobs", { count: now.jobsToSettle }),
            },
          ]),
    ],
  };
}

/** The bar of an owner who works alone (B1018): what customers owe and since when, and what they paid. */
export function aloneBar(
  list: JobsToSettle | undefined,
  paid: MoneyPaid | undefined,
  look: { timeZone: string | undefined; now: Date },
): ReturnType<typeof moneyBar> {
  const { timeZone, now } = look;
  const owed = list?.totals.customersOweCents;
  const since = (timeZone && oweLine(list, { timeZone, now, t })) || undefined;
  const numbers = [
    { label: t("money.bar.paidToday"), cents: paid?.todayCents },
    { label: t("money.bar.notPaid"), cents: owed },
    { label: t("money.bar.thisMonth"), cents: paid?.monthCents },
  ];
  return {
    title:
      unpaidJobs(list).count > 0
        ? t("money.bar.customersOwe", { amount: money(owed ?? 0) })
        : t("moneyAlone.allPaid"),
    line: since,
    numbers: numbers.flatMap(({ label, cents }) =>
      cents === undefined || cents === null ? [] : [{ label, value: inWords(cents) }],
    ),
  };
}

export type BalancesView = {
  state: "loading" | "offline" | "failed" | "refused" | "empty" | "ready";
  rows: BalanceRow[];
  /** The words for a state without rows; null when rows show. */
  message: string | null;
};

/** Which state the Balances block shows. A failed reload keeps the last list. */
export function balancesView(query: {
  balances: readonly ListedBalance[] | Refused | undefined;
  isPending: boolean;
  errorCode: string | null;
  look?: BalancesLook;
}): BalancesView {
  const { balances } = query;
  if (isRefused(balances)) return { state: "refused", rows: [], message: t("money.refused") };
  if (balances === undefined) {
    const state = balanceState({ ...query, hasData: false });
    // balanceState never says ready without data; this only narrows the type for the message key.
    const shown = state === "ready" ? "failed" : state;
    return { state: shown, rows: [], message: t(`money.owner.${shown}`) };
  }
  const rows = balanceRows(balances, query.look);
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

/** A part of the Money page. `number` names the business when there is more than one of its kind. */
export type MoneyPart =
  /** The total card and the Settle up rows. */
  | { kind: "owner"; businessId: string; number: number | null }
  | { kind: "look_back" }
  /** The person's own balance card. */
  | { kind: "own"; businessId: string; number: number | null }
  /** No balance to show in any business. */
  | { kind: "none" };

const numbered = <K extends "owner" | "own">(kind: K, ids: string[]) =>
  ids.map((businessId, index) => ({
    kind,
    businessId,
    number: ids.length > 1 ? index + 1 : null,
  }));

/** The page, top to bottom: what is owed now, then Look back. */
export function moneyParts(businesses: BusinessActions): MoneyPart[] {
  const owner = numbered("owner", ownerBalanceBusinesses(businesses));
  const own = numbered("own", balanceBusinesses(businesses));
  const hasNone = owner.length + own.length === 0;
  return [...owner, ...own, { kind: "look_back" }, ...(hasNone ? [{ kind: "none" } as const] : [])];
}

/** Whose settle-up day shows under the title: the one owner business, if they may read its day. */
export function settleDayBusiness(businesses: BusinessActions): string | null {
  const [only, ...others] = ownerBalanceBusinesses(businesses);
  if (only === undefined || others.length > 0) return null;
  return businesses[only]?.includes("business.manage") ? only : null;
}

/** "Settle-up day is Friday"; null while the day is not read or there is none to show. */
export const settleDayLine = (
  businesses: BusinessActions,
  weekday: number | undefined,
): string | null =>
  weekday === undefined || settleDayBusiness(businesses) === null
    ? null
    : t("money.owner.settleUpDay", { day: weekdayName(weekday, DEFAULT_LOCALE) });

/** The line over the amount on a tech's page, which has their name as its title (B820). */
export const techBalanceLabel = (cents: number): string =>
  t(cents < 0 ? "money.owner.owesYou" : cents > 0 ? "money.owner.youOwe" : "money.settled");

/** Settle up and Close week show for someone who settles, and only when there is money to settle. */
export const canCloseWeek = (actions: readonly string[], cents: number): boolean =>
  actions.includes("settlement.manage") && cents !== 0;

export type TechBalanceHead = {
  /** Null: no row names the tech. */
  name: string | null;
  label: string;
  cents: number;
  row: Balance | null;
};

/**
 * The tech screen's head (B289). Null while nothing is read, so the state card shows and no
 * name is built. Only a loaded row names the tech; no row means settled, with no name.
 */
export function techBalanceHead(
  balances: readonly Balance[] | undefined,
  techId: string,
): TechBalanceHead | null {
  if (balances === undefined) return null;
  const row = balances.find((one) => one.techId === techId) ?? null;
  const cents = row?.balanceCents ?? 0;
  const name = row === null ? null : personName(row.techName);
  return { name, label: techBalanceLabel(cents), cents, row };
}
