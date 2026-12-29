// What the items, the totals and the fields of an estimate or an invoice say (B485), without React.
import {
  basisPointsOfText,
  type Cents,
  centsOfText,
  DEFAULT_LOCALE,
  type Estimate,
  estimateLimits,
  firstNameOf,
  formatDate,
  formatMoney,
  formatTime,
  oneLine,
  type PricedForm,
  type PricedFormField,
  type PricedFormLine,
  type PricedFormProblem,
  type PricedFormProblems,
  pricedForm,
  taxPercentText,
} from "@jovi/shared";
import type { MoneyLine } from "@jovi/ui";
import { t } from "../../i18n";

/** The saved amounts, of either. */
type Priced = Pick<
  Estimate,
  "lines" | "taxBasisPoints" | "note" | "subtotalCents" | "taxCents" | "totalCents"
>;

/** What a page shows of its form. */
export interface PricedPage {
  form: PricedForm;
  /** As saved; null: not yet. */
  shown: Priced | null;
  problems: PricedFormProblems;
  /** The saved amounts don't fit the form: they come with the next save. */
  isStale: boolean;
  isEditing: boolean;
  /** The item whose fields show. */
  openItem: number | null;
}

/** How the last press went. */
export type PressNotice =
  | { kind: "done"; line: string }
  | { kind: "refused"; line: string }
  /** Someone else saved it: the typed text stays until the person asks for the saved one. */
  | { kind: "conflict" }
  | { kind: "failed"; line: string; onRetry: () => void };

export const centsText = (cents: number): string => formatMoney(cents as Cents);

/** "Dec 22, 2026" by the business's day. */
export const dayText = (at: string, timeZone: string): string =>
  formatDate(at, { locale: DEFAULT_LOCALE, timeZone, show: "date" });

/** "Dec 22", with the year only when it is another one. For the new look. */
export function shortDay(at: string, timeZone: string, now = new Date()): string {
  const yearOf = (day: Date) =>
    new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone, year: "numeric" }).format(day);
  const show = yearOf(new Date(at)) === yearOf(now) ? "monthDay" : "date";
  return formatDate(at, { locale: DEFAULT_LOCALE, timeZone, show });
}

/** An item with no words yet is named by its place. */
const itemName = (text: string, at: number): string =>
  oneLine(text) || t("priced.itemNumber", { number: at + 1 });

/** "2 × $45.00"; what can't be read shows as typed. */
function timesText(quantity: string, price: string): string {
  const cents = centsOfText(price);
  const shown = typeof cents === "number" ? centsText(cents) : price.trim();
  if (!quantity.trim() || !shown) return quantity.trim() || shown;
  return t("priced.times", { quantity: quantity.trim(), price: shown });
}

export interface ItemRow {
  /** Its place: items have no id. */
  id: string;
  name: string;
  line: string;
  amount: string;
  hasProblem: boolean;
}

/** The items as rows. An item keeps its total while its quantity and price are the saved ones. */
export function itemRows({ form, shown, problems }: PricedPage): ItemRow[] {
  const saved = pricedForm(shown).lines;
  const wrong = Object.keys(problems);
  return form.lines.map(({ text, quantity, price }, at) => {
    const same = saved.findIndex((one) => one.quantity === quantity && one.price === price);
    const totalCents = shown?.lines[same]?.totalCents;
    const hasProblem = wrong.some((field) => field.startsWith(`lines.${at}.`));
    return {
      id: String(at),
      name: itemName(text, at),
      line: hasProblem ? t("priced.checkItem") : timesText(quantity, price),
      amount: totalCents === undefined ? t("priced.noAmount") : centsText(totalCents),
      hasProblem,
    };
  });
}

/** The API's totals, or "—" for each while what is typed may change them. */
export function totalLines({
  form,
  shown,
  isStale,
}: Pick<PricedPage, "form" | "shown" | "isStale">): MoneyLine[] {
  const saved = isStale ? null : shown;
  const money = (cents: number | undefined) =>
    cents === undefined ? t("priced.noAmount") : centsText(cents);
  const rate = saved ? saved.taxBasisPoints : basisPointsOfText(form.taxPercent);
  const tax = rate ? t("priced.taxRate", { rate: taxPercentText(rate) }) : t("priced.tax");
  return [
    {
      key: "subtotal",
      label: t("priced.subtotal"),
      amount: money(saved?.subtotalCents),
      look: "quiet",
    },
    { key: "tax", label: tax, amount: money(saved?.taxCents), look: "quiet" },
    { key: "total", label: t("priced.total"), amount: money(saved?.totalCents) },
  ];
}

/** What is wrong with a field, in words that fit under it. */
export function problemText(
  field: PricedFormField,
  problem: PricedFormProblem | undefined,
): string | undefined {
  if (!problem) return undefined;
  const { maxQuantity, maxCents, noteMaxChars, lineTextMaxChars } = estimateLimits;
  if (field === "taxPercent") return t("priced.problem.tax");
  if (field.endsWith(".quantity")) {
    return t("priced.problem.quantity", { min: 1, max: maxQuantity });
  }
  if (field.endsWith(".price")) {
    if (problem === "missing") return t("priced.problem.priceMissing");
    if (problem === "invalid") return t("priced.problem.price");
    return t("priced.problem.priceTooHigh", { max: centsText(maxCents) });
  }
  if (problem === "missing") return t("priced.problem.itemMissing");
  return t("priced.problem.tooLong", {
    max: field === "note" ? noteMaxChars : lineTextMaxChars,
  });
}

/** What an item comes to: whole cents, so it is what the API answers too. Null: not to be read yet. */
export function lineCents({ quantity, price }: PricedFormLine): number | null {
  const cents = centsOfText(price);
  const many = wholeCount(quantity);
  return typeof cents === "number" && many !== null ? cents * many : null;
}

/** Left blank it is 1 (checkPricedForm). */
export function wholeCount(quantity: string): number | null {
  const typed = quantity.trim() || "1";
  const many = /^\d+$/.test(typed) ? Number(typed) : 0;
  return many >= 1 && many <= estimateLimits.maxQuantity ? many : null;
}

/** "Sarah"; without a name "the customer". */
export const whoText = (name: string | null | undefined): string =>
  firstNameOf(name) || t("priced.theCustomer");

/** Who a draft is for: "For Sarah Miller, 12 Oak St". */
export const forLine = (
  name: string | null | undefined,
  address: string | null | undefined,
  version: number,
): string =>
  [
    t("priced.for", { who: name || t("priced.theCustomer") }),
    address,
    version > 1 ? t("priced.versionShort", { version }) : null,
  ]
    .filter(Boolean)
    .join(", ");

/** When a waiting email goes out by itself (B525). */
export function emailWaitsText(until: string, timeZone: string): string {
  const zone = { locale: DEFAULT_LOCALE, timeZone };
  return t("priced.emailWaitsBody", {
    time: formatTime(until, zone),
    day: formatDate(until, { ...zone, show: "monthDay" }),
  });
}
