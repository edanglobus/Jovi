// The typed form an estimate and an invoice share (B334, B562): items, tax and a note, checked into the
// request's body. A problem is a code, the words are each app's. No sum of money here: totals are the API's.
// Spec: agent-os/specs/2026-12-23-2230-web-create-invoice
import { type Estimate, type EstimateLineInput, estimateLimits } from "./contract/estimates";
import { cleanLines, oneLine } from "./control-characters";
import { type Cents, centsOfText, formatMoney } from "./money";

export type PricedFormLine = { text: string; quantity: string; price: string };
/** Everything as typed. */
export type PricedForm = { lines: PricedFormLine[]; taxPercent: string; note: string };

export type PricedFormField = `lines.${number}.${keyof PricedFormLine}` | "taxPercent" | "note";
export type PricedFormProblem = "missing" | "invalid" | "too_long" | "too_high";
export type PricedFormProblems = Partial<Record<PricedFormField, PricedFormProblem>>;

/** What a save of either takes, without the business. */
export type PricedFormBody = { lines: EstimateLineInput[]; taxBasisPoints: number; note: string };
export type PricedFormCheck =
  | { ok: true; body: PricedFormBody }
  | { ok: false; problems: PricedFormProblems };

/** The saved estimate or invoice, as far as the form shows it. */
export type PricedSaved = Pick<Estimate, "lines" | "taxBasisPoints" | "note">;

export const EMPTY_PRICED_LINE: PricedFormLine = { text: "", quantity: "", price: "" };

/** "8.25" or "8.25%" -> 825; blank -> 0; not a rate from 0 to 100 -> undefined. By its digits. */
export function basisPointsOfText(text: string): number | undefined {
  const compact = text.trim().replace(/\s*%$/, "");
  if (compact === "") return 0;
  const [, whole, part = ""] = /^(\d+)(?:\.(\d{1,2}))?$/.exec(compact) ?? [];
  if (whole === undefined) return undefined;
  const points = Number(whole) * 100 + Number(part.padEnd(2, "0"));
  return points <= estimateLimits.maxTaxBasisPoints ? points : undefined;
}

/** 825 -> "8.25%", 800 -> "8%". */
export function taxPercentText(basisPoints: number): string {
  const part = String(basisPoints % 100)
    .padStart(2, "0")
    .replace(/0+$/, "");
  return `${Math.floor(basisPoints / 100)}${part && `.${part}`}%`;
}

/**
 * What is saved as text to edit; null is a new one, which starts with `startRate`, the business's saved
 * tax rate in basis points (B487). There is always a line to type in.
 */
export function pricedForm(saved: PricedSaved | null, startRate?: number): PricedForm {
  const rate = saved ? saved.taxBasisPoints : startRate;
  const lines = (saved?.lines ?? []).map((line) => ({
    text: line.text,
    quantity: String(line.quantity),
    price: formatMoney(line.unitCents as Cents),
  }));
  return {
    lines: lines.length > 0 ? lines : [EMPTY_PRICED_LINE],
    taxPercent: rate === undefined ? "" : taxPercentText(rate),
    note: saved?.note ?? "",
  };
}

/** The saved amounts no longer fit what is typed: an item or the tax changed. */
export const pricedAmountsChanged = (
  form: PricedForm,
  saved: PricedSaved | null,
  startRate?: number,
): boolean =>
  JSON.stringify(amountsOf(form)) !== JSON.stringify(amountsOf(pricedForm(saved, startRate)));

const amountsOf = ({ lines, taxPercent }: PricedForm) => [
  lines.map(({ text, quantity, price }) => [text, quantity, price]),
  taxPercent,
];

/** True once anything typed differs from what is saved (null: from the form a new one starts with). */
export const pricedFormChanged = (
  form: PricedForm,
  saved: PricedSaved | null,
  startRate?: number,
): boolean => form.note !== pricedForm(saved).note || pricedAmountsChanged(form, saved, startRate);

/** A line with every field blank is not an item: it is dropped on save. */
export const isBlankPricedLine = (line: PricedFormLine): boolean =>
  oneLine(`${line.text}${line.quantity}${line.price}`) === "";

const wholeNumber = (text: string, min: number, max: number): number | undefined => {
  const value = /^\d+$/.test(text.trim()) ? Number(text) : undefined;
  return value !== undefined && value >= min && value <= max ? value : undefined;
};

export type ReadField<Value> = { value: Value } | { problem: PricedFormProblem };

// Texts are cleaned, not refused: a saved one may be older than the contract's rule (B571).
function readText(text: string): ReadField<string> {
  const value = oneLine(text);
  if (value === "") return { problem: "missing" };
  return value.length > estimateLimits.lineTextMaxChars ? { problem: "too_long" } : { value };
}

/** A whole number from `min` to `max`. */
export function readNumber(text: string, min: number, max: number): ReadField<number> {
  if (text.trim() === "") return { problem: "missing" };
  const value = wholeNumber(text, min, max);
  return value === undefined ? { problem: "invalid" } : { value };
}

function readPrice(text: string): ReadField<number> {
  const cents = centsOfText(text);
  if (cents === null) return { problem: "missing" };
  if (cents === undefined) return { problem: "invalid" };
  return cents > estimateLimits.maxCents ? { problem: "too_high" } : { value: cents };
}

function readTax(text: string): ReadField<number> {
  const value = basisPointsOfText(text);
  return value === undefined ? { problem: "invalid" } : { value };
}

function readNote(text: string): ReadField<string> {
  const value = cleanLines(text);
  return value.length > estimateLimits.noteMaxChars ? { problem: "too_long" } : { value };
}

/** The body to send, or what is wrong by field, in the order the fields show. */
export function checkPricedForm(form: PricedForm): PricedFormCheck {
  const problems: PricedFormProblems = {};
  // A refused value never leaves this function: the answer is then the problems.
  const take = <Value>(field: PricedFormField, read: ReadField<Value>, none: Value): Value => {
    if ("value" in read) return read.value;
    problems[field] = read.problem;
    return none;
  };
  const lines: EstimateLineInput[] = [];
  form.lines.forEach((line, at) => {
    if (isBlankPricedLine(line)) return;
    lines.push({
      text: take(`lines.${at}.text`, readText(line.text), ""),
      quantity: take(
        `lines.${at}.quantity`,
        // Most items are one of a thing: left blank means 1, as its placeholder says (B888).
        readNumber(line.quantity.trim() || "1", 1, estimateLimits.maxQuantity),
        0,
      ),
      unitCents: take(`lines.${at}.price`, readPrice(line.price), 0),
    });
  });
  const taxBasisPoints = take("taxPercent", readTax(form.taxPercent), 0);
  const note = take("note", readNote(form.note), "");
  if (Object.keys(problems).length > 0) return { ok: false, problems };
  return { ok: true, body: { lines, taxBasisPoints, note } };
}
