// The words of one ledger line under the balance (F5, B91): its job, why it is that much, and the
// API's cents as they are. Spec: agent-os/specs/2026-12-14-2034-tech-ledger-lines,
// 2026-12-15-0142-ledger-line-labels, 2026-12-27-0140-eighteen-design-changes (3)
import {
  type Cents,
  type DateFormat,
  formatDate,
  formatMoney,
  type LinePay,
  type ListedLedgerEntry,
} from "@jovi/shared";
import { t } from "../../i18n";
import type { MyBalance } from "./balance";

export type LedgerLine = { title: string; detail: string; amount: string };

export type LineLook = {
  /** Who owes whom, from the tech's side, once it is read. */
  balance?: MyBalance["kind"] | undefined;
  /** The owner reads a tech's lines; else the tech reads their own. */
  isOwner?: boolean;
};

// U+2212, the real minus sign the design uses (acceptance.md), not a hyphen.
const MINUS = "−";

/** Under a balance that says who owes, a line that adds to it needs no sign. */
function signed(cents: number, balance: MyBalance["kind"] | undefined): string {
  const money = formatMoney(Math.abs(cents) as Cents);
  if (cents === 0) return money;
  if (balance === "you_owe" || balance === "owed_to_you") {
    const addsToIt = cents < 0 === (balance === "you_owe");
    return addsToIt ? money : `${MINUS}${money}`;
  }
  return `${cents > 0 ? "+" : MINUS}${money}`;
}

/** Null when the money doesn't say it plainly. */
function tookAndKept(pay: LinePay | null): { paid: string; kept: string } | null {
  if (!pay || pay.paidCents <= 0 || pay.techShareCents < 0) return null;
  const short = (cents: number) =>
    formatMoney(cents as Cents, undefined, undefined, { trimZeroCents: true });
  return { paid: short(pay.paidCents), kept: short(pay.techShareCents) };
}

/** "You took $140 cash, you keep $49"; null when the money doesn't say it plainly. */
function reason(pay: LinePay | null, isOwn: boolean): string | null {
  const words = tookAndKept(pay);
  if (!pay || !words) return null;
  if (pay.paidTo === "business") {
    return t(isOwn ? "money.lines.businessPaid" : "money.lines.youWerePaid", words);
  }
  if (pay.paymentMethod === "cash") {
    return t(isOwn ? "money.lines.youTookCash" : "money.lines.theyTookCash", words);
  }
  return t(isOwn ? "money.lines.youTook" : "money.lines.theyTook", words);
}

export function ledgerLine(
  entry: ListedLedgerEntry,
  zone: DateFormat,
  { balance, isOwner = false }: LineLook,
): LedgerLine {
  const date = formatDate(entry.createdAt, { ...zone, show: "date" });
  const { jobTypeName, jobNumber } = entry;
  const type =
    jobTypeName === null || jobNumber === null
      ? jobTypeName
      : t("money.lines.numbered", { type: jobTypeName, number: jobNumber });
  const amount = signed(entry.cents, balance);
  // A job line is titled by its type; a correction keeps its words and names the type beside the date.
  if (entry.kind === "job") {
    return {
      title: type ?? t("money.lines.job"),
      detail: reason(entry.pay, !isOwner) ?? date,
      amount,
    };
  }
  return {
    title: t("money.lines.correction"),
    detail: type === null ? date : t("money.lines.detail", { type, date }),
    amount,
  };
}

/** `day`: "Dec 20", under the amount, so two jobs of one kind and price can be told apart. */
export type WhyLine = LedgerLine & { day?: string };

/** Names for the new look's words: the tech's first name when the owner reads, null on their own. */
export type WhyLook = { techFirst: string | null; balance?: MyBalance["kind"] | undefined };

function whyTitle(entry: ListedLedgerEntry, isOwn: boolean): string {
  const type = entry.jobTypeName ?? t("money.lines.job");
  if (entry.pay?.paidTo === "business") {
    return t(isOwn ? "money.why.toBusiness" : "money.why.toYou", { type });
  }
  return entry.pay?.paymentMethod === "cash" ? t("money.why.cash", { type }) : type;
}

/** One line of "Why this amount" (B912): "Lockout, cash", "Mike took $150, keeps $52.50". */
export function whyLine(
  entry: ListedLedgerEntry,
  zone: DateFormat,
  { techFirst, balance }: WhyLook,
): WhyLine {
  const plain = ledgerLine(entry, zone, { balance, isOwner: techFirst !== null });
  const words = entry.kind === "job" ? tookAndKept(entry.pay) : null;
  if (!words) return plain;
  const isToBusiness = entry.pay?.paidTo === "business";
  return {
    title: whyTitle(entry, techFirst === null),
    detail:
      techFirst === null
        ? t(isToBusiness ? "money.why.businessPaid" : "money.why.youTook", words)
        : t(isToBusiness ? "money.why.youWerePaid" : "money.why.theyTook", {
            ...words,
            name: techFirst,
          }),
    amount: plain.amount,
    day: formatDate(entry.createdAt, { ...zone, show: "monthDay" }),
  };
}
