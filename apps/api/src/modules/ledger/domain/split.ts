import { type Cents, err, ok, type Result } from "@jovi/shared";

/** Who paid for the parts, or who took the customer's money. */
export type Party = "tech" | "business";

export interface SplitInput {
  /** What the customer paid for the job. */
  amount: Cents;
  partsCents: Cents;
  partsPaidBy: Party;
  /** Whole percent 0-100 that goes to the tech after parts are paid back. */
  techPercent: number;
}

export interface JobSplit {
  techShare: Cents;
  businessShare: Cents;
}

/**
 * amount_not_cents: amount or parts not whole (safe integer) cents. amount_negative: below zero.
 * percent_invalid: not a whole 0-100.
 */
export type SplitError = "amount_not_cents" | "amount_negative" | "percent_invalid";

/**
 * The job percent beats the job type percent (B298), then the tech percent, then the business
 * default. Null or missing falls through; 0 is a percent. splitJob checks the result.
 */
export function pickSplitPercent(percents: {
  job?: number | null;
  jobType?: number | null;
  tech?: number | null;
  business: number;
}): number {
  return percents.job ?? percents.jobType ?? percents.tech ?? percents.business;
}

/**
 * Pays parts back to whoever paid, then splits the rest by the tech percent. When parts cost
 * more than the job, the rest is a loss and is shared the same way (issue #6), so a share can be
 * below zero. The tech's part rounds toward zero, so a leftover cent (of profit or loss) goes to
 * the business.
 */
export function splitJob(input: SplitInput): Result<JobSplit, SplitError> {
  const { amount, partsCents, partsPaidBy, techPercent } = input;
  if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(partsCents))
    return err("amount_not_cents");
  if (amount < 0 || partsCents < 0) return err("amount_negative");
  if (!Number.isInteger(techPercent) || techPercent < 0 || techPercent > 100)
    return err("percent_invalid");

  const rest = amount - partsCents;
  const size = Math.abs(rest);
  // Split dollars and leftover cents apart so the product never passes 2^53.
  const techPart =
    Math.floor(size / 100) * techPercent + Math.floor(((size % 100) * techPercent) / 100);
  // 0 - x, not -x, so a zero tech part is 0 and never -0.
  const techCut = rest < 0 ? 0 - techPart : techPart;
  const techShare = (partsPaidBy === "tech" ? techCut + partsCents : techCut) as Cents;
  return ok({ techShare, businessShare: (amount - techShare) as Cents });
}

/**
 * Change to the tech's balance. Positive: the business owes the tech.
 * Negative: the tech owes the business. Whoever holds the money owes the other side its share.
 */
export function balanceChange(split: JobSplit, collectedBy: Party): Cents {
  return (collectedBy === "tech" ? 0 - split.businessShare : split.techShare) as Cents;
}

/** One part line's cost and who paid it (glossary "Part line"). */
export interface PartCost {
  costCents: Cents;
  paidBy: Party;
}

/**
 * splitJob for part lines with their own payers (B16): the rest is split as if the business paid
 * every part, then the tech's own parts go back to the tech. Same shares as splitJob when one
 * party paid them all.
 */
export function splitPartLines(input: {
  amount: Cents;
  parts: readonly PartCost[];
  techPercent: number;
}): Result<JobSplit, SplitError> {
  if (input.parts.some((part) => !Number.isSafeInteger(part.costCents))) {
    return err("amount_not_cents");
  }
  const total = (paidBy?: Party) =>
    input.parts
      .filter((part) => !paidBy || part.paidBy === paidBy)
      .reduce((sum, part) => sum + part.costCents, 0) as Cents;
  const split = splitJob({
    amount: input.amount,
    partsCents: total(),
    partsPaidBy: "business",
    techPercent: input.techPercent,
  });
  if (!split.ok) return split;
  const techParts = total("tech");
  return ok({
    techShare: (split.value.techShare + techParts) as Cents,
    businessShare: (split.value.businessShare - techParts) as Cents,
  });
}
