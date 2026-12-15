// The owner web's Money page (F5, F12, design reports-and-payroll Balances and settlements):
// cards, rows, history, lines and drawer words, page state, which business. The API decides
// every number; this only picks, sorts and words them.
// Spec: agent-os/specs/2026-12-15-0715-web-money
import {
  type Balance,
  type BusinessActions,
  balanceTotals,
  type Cents,
  compareBalances,
  DEFAULT_LOCALE,
  formatDate,
  formatMoney,
  type LedgerEntry,
  type Settlement,
  settleSide,
} from "@jovi/shared";
import { t } from "../../i18n";
import {
  firstBusinessWith,
  type PageState,
  pageState,
  type QueryView,
  type ZoneState,
} from "../ui";

/** Open lines per drawer page; Show more adds the next. */
export const LINES_PAGE_SIZE = 20;
/** Settlements asked per tech for the history. */
export const HISTORY_PAGE_SIZE = 10;
/** History rows shown, newest first across techs. */
export const HISTORY_SHOWN = 10;

// U+2212, the real minus sign the design uses, not a hyphen.
const MINUS = "−";

const money = (cents: number) => formatMoney(Math.abs(cents) as Cents);
const day = (at: string, timeZone: string) =>
  formatDate(at, { locale: DEFAULT_LOCALE, timeZone, show: "date" });

/** The business the page shows: the first by id where the person sees every balance. */
export const moneyBusiness = (businesses: BusinessActions): string | null =>
  firstBusinessWith(businesses, ["balance.view_all"]);

/** Settle up and Close week also need settlement.manage. Display only, the API decides. */
export const maySettle = (businesses: BusinessActions, businessId: string | null): boolean =>
  businessId !== null && (businesses[businessId] ?? []).includes("settlement.manage");

/** The name the owner sees: a deleted person keeps their row, without a name. */
export const techName = (name: string | null | undefined): string => name ?? t("money.formerTech");

export type MoneyCard = { amount: string; detail: string | null };

function sideDetail(techs: readonly Balance[], to: boolean): string | null {
  const [first, second] = techs.map((one) => techName(one.techName));
  if (first === undefined) return null;
  if (techs.length > 2) return t(to ? "money.toMany" : "money.fromMany", { count: techs.length });
  if (second === undefined) return t(to ? "money.toOne" : "money.fromOne", { name: first });
  return t(to ? "money.toTwo" : "money.fromTwo", { first, second });
}

/** Owed to you and You owe: the sum on each side and who it is, largest first. */
export function moneyCards(balances: readonly Balance[]): {
  owedToYou: MoneyCard;
  youOwe: MoneyCard;
} {
  const totals = balanceTotals(balances);
  return {
    owedToYou: {
      amount: money(totals.owedToYou.cents),
      detail: sideDetail(totals.owedToYou.techs, false),
    },
    youOwe: { amount: money(totals.youOwe.cents), detail: sideDetail(totals.youOwe.techs, true) },
  };
}

export type TechRow = {
  techId: string;
  name: string;
  status: string;
  /** From the business's side: "+" when the tech owes, "−" when the business owes. */
  balance: string;
  lastSettled: string;
  cents: number;
};

/** The tech's newest settlement among those read. */
const newestOf = (settlements: readonly Settlement[], techId: string): Settlement | undefined =>
  settlements
    .filter((one) => one.techId === techId)
    .reduce<Settlement | undefined>(
      (newest, one) => (newest === undefined || one.closedAt > newest.closedAt ? one : newest),
      undefined,
    );

/** One row per tech, $0 techs too, in `compareBalances` order. */
export function techRows(
  balances: readonly Balance[],
  settlements: readonly Settlement[],
  timeZone: string,
): TechRow[] {
  return [...balances].sort(compareBalances).map((one) => {
    const cents = one.balanceCents;
    const newest = newestOf(settlements, one.techId);
    return {
      techId: one.techId,
      name: techName(one.techName),
      status: t(
        cents < 0
          ? "money.status.owesYou"
          : cents > 0
            ? "money.status.youOwe"
            : "money.status.settled",
      ),
      balance: cents < 0 ? `+${money(cents)}` : cents > 0 ? `${MINUS}${money(cents)}` : money(0),
      lastSettled: newest ? day(newest.closedAt, timeZone) : t("money.none"),
      cents,
    };
  });
}

export type LedgerLine = { title: string; detail: string; amount: string };

/**
 * One ledger line as the tech sees it on the phone (B91, B142): signed from the tech's side,
 * titled by its job type. A settlement's entries carry no job type.
 */
export function lineOf(
  entry: LedgerEntry & { jobTypeName?: string | null },
  timeZone: string,
): LedgerLine {
  const sign = entry.cents > 0 ? "+" : entry.cents < 0 ? MINUS : "";
  const amount = `${sign}${money(entry.cents)}`;
  const date = day(entry.createdAt, timeZone);
  const type = entry.jobTypeName ?? null;
  if (entry.kind === "job") return { title: type ?? t("money.lines.job"), detail: date, amount };
  return {
    title: t("money.lines.correction"),
    detail: type === null ? date : t("money.lines.detail", { type, date }),
    amount,
  };
}

/** "$416.50 received" when the tech paid the business, "$63.00 paid" when the business paid. */
export function settlementAmount(amountCents: number): string {
  const side = settleSide(amountCents);
  const amount = money(amountCents);
  return side === null ? amount : t(`money.history.${side}`, { amount });
}

export type HistoryRow = {
  id: string;
  techId: string;
  name: string;
  closed: string;
  amount: string;
};

/** The newest settlements across techs, newest first, worded for the history list. */
export function historyRows(
  settlements: readonly Settlement[],
  balances: readonly Balance[],
  timeZone: string,
): HistoryRow[] {
  const names = new Map(balances.map((one) => [one.techId, one.techName]));
  return [...settlements]
    .sort((a, b) => (a.closedAt < b.closedAt ? 1 : a.closedAt > b.closedAt ? -1 : 0))
    .slice(0, HISTORY_SHOWN)
    .map((one) => ({
      id: one.id,
      techId: one.techId,
      name: techName(names.get(one.techId)),
      closed: t("money.history.closed", {
        date: day(one.closedAt, timeZone),
        count: one.entryCount,
      }),
      amount: settlementAmount(one.amountCents),
    }));
}

/** The settlement drawer's title: "Dani · Dec 5, 2026". */
export const settlementTitle = (name: string, closedAt: string, timeZone: string): string =>
  t("money.settlement.title", { name, date: day(closedAt, timeZone) });

/** The tech drawer's line over the amount: who owes whom, or all settled. */
export const techLabel = (cents: number, name: string): string =>
  cents < 0
    ? t("money.techOwes", { name })
    : cents > 0
      ? t("money.youOweTech", { name })
      : t("money.techSettled", { name });

/** The amount under that line, without a sign: the line says who owes. */
export const amountText = (cents: number): string => money(cents);

/** The page's states: the shared ones, a held list after a failed reload, and no business. */
export type MoneyState = PageState | "stale" | "no_access";

const GONE = new Set(["not_found", "permission_denied"]);

/**
 * Which state the page shows. Loading until the business time zone is known, the error state
 * when it can't be read. A failed reload keeps the held balances (offline banner for no
 * connection, stale banner for any other failure), unless access is gone (403, 404).
 */
export function moneyState(
  businessId: string | null,
  query: QueryView,
  zone: ZoneState,
): MoneyState {
  if (businessId === null) return "no_access";
  if (zone === "failed") return "error";
  if (zone === "loading") return "loading";
  if (query.errorCode !== null && GONE.has(query.errorCode)) return "error";
  const state = pageState(query);
  return state === "error" && query.hasData ? "stale" : state;
}
