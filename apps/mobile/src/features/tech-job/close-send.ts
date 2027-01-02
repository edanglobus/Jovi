// What the close screen does with the answer (F4). The numbers shown are the API's, never the
// app's own split. Spec: agent-os/specs/2026-12-14-1620-close-job-screens
// What an answer means moved down to @jovi/shared, for the web too (B321).
import {
  type Cents,
  type ClosePreview,
  type CustomerLines,
  customerLineRows,
  formatMoney,
  hasNoSplit,
  type JobClose,
  type PreviewView,
  taxPercentText,
} from "@jovi/shared";
import type { MoneyLine } from "@jovi/ui";
import { t } from "../../i18n";
import { type CloseBody, withTax } from "./close-form";
import { owedOf } from "./not-paid";

export { type CloseOutcome, closeOutcome } from "@jovi/shared";

export type BalanceMove = { kind: "owed_to_you" | "you_owe" | "none"; cents: Cents };

/** A price with the tax on top of it, as the API says them. */
export type Taxed = Pick<ClosePreview, "amountCents" | "taxBasisPoints" | "taxCents"> & {
  /** Only on a saved close (B1010). */
  customerLines?: CustomerLines | null | undefined;
};

export type ClosedSummary =
  | { kind: "no_split"; paid: Taxed }
  | { kind: "done"; paid: Taxed; keepCents: Cents; move: BalanceMove }
  /** Closed, and the customer pays later (B933); null: no price yet. */
  | { kind: "not_paid"; owedCents: number | null }
  | { kind: "canceled" };

/** Signed ledger cents (positive: the business owes the tech) as words to show. */
export function balanceMove(cents: number): BalanceMove {
  if (cents > 0) return { kind: "owed_to_you", cents: cents as Cents };
  if (cents < 0) return { kind: "you_owe", cents: -cents as Cents };
  return { kind: "none", cents: 0 as Cents };
}

export function closedSummary(close: JobClose): ClosedSummary {
  if (close.money) return moneySummary(close.money);
  const owedCents = owedOf(close);
  return owedCents === undefined ? { kind: "canceled" } : { kind: "not_paid", owedCents };
}

type SplitMoney = Taxed & Parameters<typeof hasNoSplit>[0] & Pick<ClosePreview, "techShareCents">;

/** The API's split in words: of a close, or of the preview it answered before the signal went. */
type PaidSummary = Extract<ClosedSummary, { kind: "no_split" | "done" }>;

export function moneySummary(money: SplitMoney): PaidSummary {
  if (hasNoSplit(money)) return { kind: "no_split", paid: money };
  return {
    kind: "done",
    paid: money,
    keepCents: money.techShareCents as Cents,
    move: balanceMove(money.balanceChangeCents),
  };
}

type DoneBody = Extract<CloseBody, { result: "done" }>;

/** The preview, when its split is of this close. Who has the money changes who gives whom, not what each keeps. */
export function previewOf(body: DoneBody, view: PreviewView): ClosePreview | null {
  if (view.kind !== "ready") return null;
  const { preview } = view;
  const sumOf = (parts: { costCents: number }[]) =>
    parts.reduce((sum, { costCents }) => sum + costCents, 0);
  const parts = body.parts ?? [];
  const isOfThis =
    preview.amountCents === body.amountCents &&
    preview.partsCents === sumOf(parts) &&
    (preview.taxBasisPoints ?? null) === (body.taxBasisPoints ?? null) &&
    // An owner's own job is all the business's, whoever the body names as the payer (B641).
    (hasNoSplit(preview) ||
      preview.techPartsCents === sumOf(parts.filter(({ paidBy }) => paidBy === "tech")));
  return isOfThis ? preview : null;
}

/**
 * What a close saved with no signal shows (never the app's own split): the preview's lines when it
 * is of this close, else only what the customer paid.
 */
export function savedLines(
  body: DoneBody,
  view: PreviewView,
): { lines: MoneyLine[]; hasSplit: boolean } {
  const preview = previewOf(body, view);
  if (preview && (hasNoSplit(preview) || preview.paidTo === body.paidTo))
    return { lines: closedLines(moneySummary(preview)), hasSplit: true };
  const paid = withTax(body.amountCents, body.taxBasisPoints);
  return {
    lines: [{ key: "paid", label: t("close.paid"), amount: formatMoney(paid as Cents) }],
    hasSplit: false,
  };
}

export const totalOf = ({ amountCents, taxCents = 0 }: Taxed) => (amountCents + taxCents) as Cents;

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

/** The job, the fee and the parts as the customer pays them (B1010). */
export const lineRows = (lines: CustomerLines, jobName: string = t("newJob.price")): MoneyLine[] =>
  customerLineRows(lines, { job: jobName, fee: t("close.fee") }).map(({ key, label, cents }) => ({
    key,
    label,
    amount: formatMoney(cents as Cents),
  }));

/** After the close: what the customer paid, over it the price and the tax when there is one. */
export const paidLines = (paid: Taxed, jobName?: string): MoneyLine[] => [
  ...(paid.customerLines
    ? lineRows(paid.customerLines, jobName)
    : paid.taxCents
      ? [
          {
            key: "price",
            label: t("newJob.price"),
            amount: formatMoney(paid.amountCents as Cents),
          },
        ]
      : []),
  ...(paid.taxCents ? [taxLine(paid)] : []),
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

export const closedLines = (summary: PaidSummary, jobName?: string): MoneyLine[] => [
  ...paidLines(summary.paid, jobName),
  ...(summary.kind === "no_split"
    ? [noSplitLine(summary.paid)]
    : splitLines(summary.keepCents, summary.move)),
];
