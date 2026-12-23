// The split of one job between the tech and the business: one rule for the API and the screens (B474,
// moved down from the API's ledger). Which percent counts stays in the API.
import { err, ok, type Result } from "./errors";
import type { Cents } from "./money";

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

/** The job the share screens use to show a percent as money; the business paid the parts. */
export const EXAMPLE_JOB = { amount: 30000 as Cents, partsCents: 4000 as Cents };

/**
 * What a whole percent (0-100) means on the example job. `businessKeeps` is after its parts: splitJob's
 * share pays them back to the business first.
 */
export function exampleSplit(percent: number): { techShare: Cents; businessKeeps: Cents } {
  const split = splitJob({ ...EXAMPLE_JOB, partsPaidBy: "business", techPercent: percent });
  if (!split.ok) throw new Error(split.error);
  const { techShare, businessShare } = split.value;
  return { techShare, businessKeeps: (businessShare - EXAMPLE_JOB.partsCents) as Cents };
}
