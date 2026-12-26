// What the close screen does with the answer (F4). The numbers shown are the API's, never the
// app's own split. Spec: agent-os/specs/2026-12-14-1620-close-job-screens
// What an answer means moved down to @jovi/shared, for the web too (B321).
import {
  type Cents,
  type ClosePreview,
  formatMoney,
  hasNoSplit,
  type JobClose,
  taxPercentText,
} from "@jovi/shared";
import type { MoneyLine } from "@jovi/ui";
import { t } from "../../i18n";

export { type CloseOutcome, closeOutcome } from "@jovi/shared";

export type BalanceMove = { kind: "owed_to_you" | "you_owe" | "none"; cents: Cents };

/** A price with the tax on top of it, as the API says them. */
export type Taxed = Pick<ClosePreview, "amountCents" | "taxBasisPoints" | "taxCents">;

export type ClosedSummary =
  | { kind: "no_split"; paid: Taxed }
  | { kind: "done"; paid: Taxed; keepCents: Cents; move: BalanceMove }
  | { kind: "canceled" };

/** Signed ledger cents (positive: the business owes the tech) as words to show. */
export function balanceMove(cents: number): BalanceMove {
  if (cents > 0) return { kind: "owed_to_you", cents: cents as Cents };
  if (cents < 0) return { kind: "you_owe", cents: -cents as Cents };
  return { kind: "none", cents: 0 as Cents };
}

export function closedSummary(close: JobClose): ClosedSummary {
  if (!close.money) return { kind: "canceled" };
  if (hasNoSplit(close.money)) {
    return { kind: "no_split", paid: close.money };
  }
  return {
    kind: "done",
    paid: close.money,
    keepCents: close.money.techShareCents as Cents,
    move: balanceMove(close.money.balanceChangeCents),
  };
}

const totalOf = ({ amountCents, taxCents = 0 }: Taxed) => (amountCents + taxCents) as Cents;

const taxLine = ({ taxBasisPoints, taxCents = 0 }: Taxed): MoneyLine => ({
  key: "tax",
  label: t("priced.taxRate", { rate: taxPercentText(taxBasisPoints ?? 0) }),
  amount: formatMoney(taxCents as Cents),
});

/** Over the split: the tax and what the customer pays; nothing without tax. */
export const taxLines = (paid: Taxed): MoneyLine[] =>
  paid.taxCents
    ? [
        taxLine(paid),
        { key: "total", label: t("close.customerPays"), amount: formatMoney(totalOf(paid)) },
      ]
    : [];

/** After the close: what the customer paid, over it the price and the tax when there is one. */
export const paidLines = (paid: Taxed): MoneyLine[] => [
  ...(paid.taxCents
    ? [
        {
          key: "price",
          label: t("newJob.price"),
          amount: formatMoney(paid.amountCents as Cents),
        },
        taxLine(paid),
      ]
    : []),
  { key: "paid", label: t("close.paid"), amount: formatMoney(totalOf(paid)) },
];

/** You keep, then what goes between the tech and the business. Below zero the words turn: never a minus. */
export function splitLines(keepCents: number, move: BalanceMove): MoneyLine[] {
  const isShort = keepCents < 0;
  const keep: MoneyLine = {
    key: "keep",
    label: t(isShort ? "close.youPayOnTop" : "close.youKeep"),
    amount: formatMoney(Math.abs(keepCents) as Cents),
    ...(!isShort && { look: "positive" as const }),
  };
  if (move.kind === "none") return [keep];
  return [
    keep,
    { key: "move", label: t(`close.move.${move.kind}`), amount: formatMoney(move.cents) },
  ];
}

/** An owner did the job: one line with all of it, parts and tax too; nothing goes between them and the business (B641). */
export const noSplitLine = (paid: Taxed): MoneyLine => ({
  key: "business",
  label: t("close.toBusiness"),
  amount: formatMoney(totalOf(paid)),
  look: "positive",
});

export const closedLines = (summary: Exclude<ClosedSummary, { kind: "canceled" }>): MoneyLine[] => [
  ...paidLines(summary.paid),
  ...(summary.kind === "no_split"
    ? [noSplitLine(summary.paid)]
    : splitLines(summary.keepCents, summary.move)),
];
