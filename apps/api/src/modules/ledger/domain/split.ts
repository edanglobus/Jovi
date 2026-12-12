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
 * parts_exceed_amount: parts cost more than the job. percent_invalid: not a whole 0-100.
 */
export type SplitError =
  | "amount_not_cents"
  | "amount_negative"
  | "parts_exceed_amount"
  | "percent_invalid";

/** The job percent beats the tech percent, which beats the business default. splitJob checks the result. */
export function pickSplitPercent(percents: {
  job?: number;
  tech?: number;
  business: number;
}): number {
  return percents.job ?? percents.tech ?? percents.business;
}

/**
 * Pays parts back to whoever paid, then splits the rest by the tech percent.
 * The tech share rounds down, so a leftover cent goes to the business.
 */
export function splitJob(input: SplitInput): Result<JobSplit, SplitError> {
  const { amount, partsCents, partsPaidBy, techPercent } = input;
  if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(partsCents))
    return err("amount_not_cents");
  if (amount < 0 || partsCents < 0) return err("amount_negative");
  if (partsCents > amount) return err("parts_exceed_amount");
  if (!Number.isInteger(techPercent) || techPercent < 0 || techPercent > 100)
    return err("percent_invalid");

  const rest = amount - partsCents;
  // Split dollars and leftover cents apart so the product never passes 2^53.
  const techCut =
    Math.floor(rest / 100) * techPercent + Math.floor(((rest % 100) * techPercent) / 100);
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
