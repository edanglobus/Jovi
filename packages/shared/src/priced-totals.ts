// The amounts of an estimate or an invoice while it is typed (B959). Only what the person sees until the save: the
// saved totals are the API's, by the same tax rule.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look
import { estimateLimits } from "./contract/estimates";
import { type Cents, centsOfText } from "./money";
import {
  basisPointsOfText,
  type PricedForm,
  type PricedFormBody,
  type PricedFormLine,
  type PricedSaved,
  readNumber,
} from "./priced-form";
import { taxOf } from "./tax";

/** null: not a price or a quantity yet. */
function lineCents({ quantity, price }: PricedFormLine): Cents | null {
  const cents = centsOfText(price);
  const many = readNumber(quantity.trim() || "1", 1, estimateLimits.maxQuantity);
  return cents == null || "problem" in many ? null : ((cents * many.value) as Cents);
}

/** What can be read so far; a line or a rate that can't be counts as nothing. */
export function typedAmounts({ lines, taxPercent }: PricedForm) {
  const each = lines.map(lineCents);
  const subtotalCents = each.reduce<number>((sum, one) => sum + (one ?? 0), 0) as Cents;
  const taxBasisPoints = basisPointsOfText(taxPercent) ?? 0;
  const taxCents = taxOf(subtotalCents, taxBasisPoints);
  return {
    /** By line, in the order typed. */
    lineCents: each,
    subtotalCents,
    taxBasisPoints,
    taxCents,
    totalCents: (subtotalCents + taxCents) as Cents,
  };
}

/** The saved one already says all of this: nothing is left to save. */
export const isPricedSaved = (
  { lines, taxBasisPoints, note }: PricedFormBody,
  saved: PricedSaved | null,
): boolean =>
  saved !== null &&
  taxBasisPoints === saved.taxBasisPoints &&
  note === (saved.note ?? "") &&
  lines.length === saved.lines.length &&
  lines.every(({ text, quantity, unitCents }, at) => {
    const one = saved.lines[at];
    return one?.text === text && one.quantity === quantity && one.unitCents === unitCents;
  });
