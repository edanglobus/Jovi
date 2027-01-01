// The owner web's Money page (F5, F12, design reports-and-payroll Balances and settlements):
// cards, rows, history, lines and drawer words, page state, which business. The API decides
// every number; this only picks, sorts and words them.
// Specs: agent-os/specs/2026-12-15-0715-web-money, 2026-12-22-2012-web-money-insights-v4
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
  type LinePay,
  type ListedLedgerEntry,
  type Settlement,
  settleSide,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import {
  firstBusinessWith,
  heldState,
  type PageState,
  type QueryView,
  viewAllBusiness,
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

/** Settle up also needs settlement.manage. Display only, the API decides. */
export const maySettle = (businesses: BusinessActions, businessId: string | null): boolean =>
  businessId !== null && (businesses[businessId] ?? []).includes("settlement.manage");

/** Look back links to Insights only when Insights shows this business too. */
export const mayLookBack = (businesses: BusinessActions, businessId: string | null): boolean =>
  businessId !== null && viewAllBusiness(businesses, "analytics.view_all") === businessId;

export type MoneyCard = { amount: string; detail: string | null };

function sideDetail(techs: readonly Balance[], to: boolean): string | null {
  const [first, second] = techs.map((one) => personName(one.techName));
  if (first === undefined) return null;
  if (techs.length > 2) return t(to ? "money.toMany" : "money.fromMany", { count: techs.length });
  if (second === undefined) return t(to ? "money.toOne" : "money.fromOne", { name: first });
  return t(to ? "money.toTwo" : "money.fromTwo", { first, second });
}

/** Techs owe you and You owe: the sum on each side and who it is, largest first. */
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

/** The day of the tech's newest settlement, or null when never settled. */
export function lastSettledDay(
  settlements: readonly Settlement[],
  techId: string,
  timeZone: string,
): string | null {
  const newest = newestOf(settlements, techId);
  return newest ? day(newest.closedAt, timeZone) : null;
}

/** One row per tech, $0 techs too, in `compareBalances` order. */
export function techRows(
  balances: readonly Balance[],
  settlements: readonly Settlement[],
  timeZone: string,
): TechRow[] {
  return [...balances].sort(compareBalances).map((one) => {
    const cents = one.balanceCents;
    return {
      techId: one.techId,
      name: personName(one.techName),
      status: t(
        cents < 0
          ? "money.status.owesYou"
          : cents > 0
            ? "money.status.youOwe"
            : "money.status.settled",
      ),
      balance: cents < 0 ? `+${money(cents)}` : cents > 0 ? `${MINUS}${money(cents)}` : money(0),
      lastSettled: lastSettledDay(settlements, one.techId, timeZone) ?? t("money.none"),
      cents,
    };
  });
}

export type LedgerLine = { title: string; detail: string; amount: string };

/** Under a balance that says who owes, a line that adds to it needs no sign. */
function signed(cents: number, balanceCents: number): string {
  if (cents === 0) return money(0);
  if (balanceCents !== 0) return `${cents < 0 === balanceCents < 0 ? "" : MINUS}${money(cents)}`;
  return `${cents > 0 ? "+" : MINUS}${money(cents)}`;
}

/** "They took $140 cash, keep $49", or with a first name "Dana took $140 in cash, keeps $49"; null when the money doesn't say it plainly. */
function reasonOf(pay: LinePay | null | undefined, first: string | null): string | null {
  if (!pay || pay.paidCents <= 0 || pay.techShareCents < 0) return null;
  const short = (cents: number) =>
    formatMoney(cents as Cents, undefined, undefined, { trimZeroCents: true });
  const words = { paid: short(pay.paidCents), kept: short(pay.techShareCents) };
  if (first !== null) {
    const named = { ...words, name: first };
    if (pay.paidTo === "business") return t("money.lines.named.youWerePaid", named);
    const how = pay.paymentMethod === "cash" ? "tookCash" : "took";
    return t(`money.lines.named.${how}`, named);
  }
  if (pay.paidTo === "business") return t("money.lines.youWerePaid", words);
  return t(
    pay.paymentMethod === "cash" ? "money.lines.theyTookCash" : "money.lines.theyTook",
    words,
  );
}

/**
 * One ledger line as on the phone (B91, B142): titled by its job, with why it is that much, signed
 * against the balance it is part of. A settlement's entries carry no job.
 */
export function lineOf(
  entry: LedgerEntry & Partial<ListedLedgerEntry>,
  timeZone: string,
  balanceCents = 0,
  first: string | null = null,
): LedgerLine {
  const amount = signed(entry.cents, balanceCents);
  const date = day(entry.createdAt, timeZone);
  const { jobTypeName, jobNumber } = entry;
  const type =
    jobTypeName && jobNumber
      ? t("money.lines.numbered", { type: jobTypeName, number: jobNumber })
      : (jobTypeName ?? null);
  if (entry.kind === "job") {
    return {
      title: type ?? t("money.lines.job"),
      detail: reasonOf(entry.pay, first) ?? date,
      amount,
    };
  }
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
  /** "Closed Dec 5, 2026 · 14 lines", the card's one line. */
  closed: string;
  date: string;
  /** "14 lines", under the date in the table. */
  lines: string;
  amount: string;
  /** "Dani paid you" or "You paid Carlos", with `sum` beside it: the new look. */
  who: string;
  sum: string;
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
    .map((one) => {
      const date = day(one.closedAt, timeZone);
      const name = personName(names.get(one.techId));
      const isReceived = settleSide(one.amountCents) === "received";
      return {
        id: one.id,
        techId: one.techId,
        name,
        closed: t("money.history.closed", { date, count: one.entryCount }),
        date,
        lines: t("money.history.lines", { count: one.entryCount }),
        amount: settlementAmount(one.amountCents),
        who: t(isReceived ? "money.history.theyPaid" : "money.history.youPaid", { name }),
        sum: money(one.amountCents),
      };
    });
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
  return heldState(query);
}
