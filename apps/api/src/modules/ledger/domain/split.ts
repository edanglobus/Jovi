import {
  type Cents,
  err,
  type JobSplit,
  ok,
  type Party,
  type Result,
  type SplitError,
  splitJob,
} from "@jovi/shared";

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
