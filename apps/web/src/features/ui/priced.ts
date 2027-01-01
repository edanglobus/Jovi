// The words and amounts of the form an estimate and an invoice share (B334, B562), without React.
import {
  type Cents,
  DEFAULT_LOCALE,
  estimateLimits,
  formatMoney,
  type Invoice,
  type NotPaid,
  type PricedFormField,
  type PricedFormProblem,
  taxPercentText,
} from "@jovi/shared";
import { t } from "../../i18n";

export const centsText = (cents: number): string => formatMoney(cents as Cents);

/** What the customer of a job closed as not paid owes (B933): "$216.50, not paid". */
export const owedText = ({ totalCents }: NotPaid): string =>
  totalCents === null
    ? t("jobs.list.notPaid")
    : t("jobs.list.notPaidAmount", { amount: centsText(totalCents) });

/** The columns of the items, on a form and on paper. */
export const itemLabels = () => ({
  item: t("priced.item"),
  quantity: t("priced.quantityShort"),
  price: t("priced.price"),
  total: t("priced.total"),
});

/** The new look's words (B959). */
export const liveLabels = () => ({
  ...itemLabels(),
  quantity: t("priced.howMany"),
  price: t("priced.priceForOne"),
});

/** Saved items as text. */
export const savedRows = (lines: Invoice["lines"]) =>
  lines.map((line, at) => ({
    id: String(at),
    item: line.text,
    quantity: String(line.quantity),
    price: centsText(line.unitCents),
    total: centsText(line.totalCents),
  }));

type Amounts = Pick<Invoice, "subtotalCents" | "taxBasisPoints" | "taxCents" | "totalCents">;

/** The API's totals, or "—" for each while they are not known. */
export function pricedTotals(saved: Amounts | null) {
  const money = (cents: number | undefined) =>
    cents === undefined ? t("priced.noAmount") : centsText(cents);
  return [
    { label: t("priced.subtotal"), value: money(saved?.subtotalCents) },
    {
      label: saved
        ? t("priced.taxRate", { rate: taxPercentText(saved.taxBasisPoints) })
        : t("priced.tax"),
      value: money(saved?.taxCents),
    },
    { label: t("priced.total"), value: money(saved?.totalCents), strong: true },
  ];
}

/** The totals of what is typed so far; no tax is "None". */
export const liveTotals = (typed: Amounts) => {
  const [, tax, total] = pricedTotals(typed);
  return [
    { label: t("priced.beforeTax"), value: centsText(typed.subtotalCents) },
    ...(typed.taxBasisPoints === 0
      ? [{ label: t("priced.tax"), value: t("priced.none") }]
      : tax
        ? [tax]
        : []),
    ...(total ? [total] : []),
  ];
};

const { lineTextMaxChars, maxQuantity, maxCents, noteMaxChars } = estimateLimits;

/** What is wrong with a field, in words that fit under it. */
export function pricedProblemText(field: PricedFormField, problem: PricedFormProblem): string {
  if (field.endsWith(".quantity")) {
    return t("priced.problem.quantity", { min: 1, max: maxQuantity });
  }
  if (field.endsWith(".price")) {
    if (problem === "missing") return t("priced.problem.priceMissing");
    if (problem === "too_high") {
      return t("priced.problem.priceTooHigh", {
        max: formatMoney(maxCents as Cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true }),
      });
    }
    return t("priced.problem.price");
  }
  if (field === "taxPercent") return t("priced.problem.tax");
  if (problem === "missing") return t("priced.problem.itemMissing");
  if (problem === "invalid") return t("priced.problem.characters");
  return t("priced.problem.tooLong", { max: field === "note" ? noteMaxChars : lineTextMaxChars });
}
