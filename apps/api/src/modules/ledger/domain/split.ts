import { type Cents, err, ok, type Result } from "@jovi/shared";

/** Who paid for the parts, or who took the customer's money. */
export type Party = "tech" | "business";

export interface SplitInput {
  /** What the customer paid for the job. */
  amount: Cents;
  partsCost: Cents;
  partsPaidBy: Party;
  /** Whole percent 0-100 that goes to the tech after parts are paid back. */
  techPercent: number;
}

export interface JobSplit {
  techShare: Cents;
  businessShare: Cents;
}

/**
 * amount_not_cents: amount or parts not whole cents. amount_negative: below zero.
 * parts_exceed_amount: parts cost more than the job. percent_invalid: not a whole 0-100.
 */
export type SplitError =
  | "amount_not_cents"
  | "amount_negative"
  | "parts_exceed_amount"
  | "percent_invalid";

/** The job percent beats the tech percent, which beats the business default. */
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
  const { amount, partsCost, partsPaidBy, techPercent } = input;
  if (!Number.isInteger(amount) || !Number.isInteger(partsCost)) return err("amount_not_cents");
  if (amount < 0 || partsCost < 0) return err("amount_negative");
  if (partsCost > amount) return err("parts_exceed_amount");
  if (!Number.isInteger(techPercent) || techPercent < 0 || techPercent > 100)
    return err("percent_invalid");

  const rest = amount - partsCost;
  const techCut = Math.floor((rest * techPercent) / 100);
  const techShare = (partsPaidBy === "tech" ? techCut + partsCost : techCut) as Cents;
  return ok({ techShare, businessShare: (amount - techShare) as Cents });
}

/**
 * Change to the tech's balance. Positive: the business owes the tech.
 * Negative: the tech owes the business. Whoever holds the money owes the other side its share.
 */
export function balanceChange(split: JobSplit, collectedBy: Party): Cents {
  return (collectedBy === "tech" ? 0 - split.businessShare : split.techShare) as Cents;
}
