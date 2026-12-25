import {
  type Cents,
  DEFAULT_TECH_PERCENT,
  defaultPaidTo,
  err,
  type JobSplit,
  ok,
  type PartLine,
  type Party,
  type PaymentMethod,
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
  /** The tech is an owner of the business: no split, whatever is set (B641). */
  techOwns?: boolean;
}): number {
  if (percents.techOwns) return 0;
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

/** The percents of a job as the database reads them (null: not set), and whether its tech is an owner. */
export interface SplitView {
  jobPercent: number | null;
  /** The percent of the newest version of the job's type (B298); beats the tech's. */
  jobTypePercent: number | null;
  techPercent: number | null;
  businessPercent: number | null;
  techOwns: boolean;
}

/** The money of a done close, the same for the close and its preview. */
export interface CloseSplit {
  parts: PartLine[];
  paidTo: Party;
  techPercent: number;
  techShareCents: Cents;
  businessShareCents: Cents;
  balanceChangeCents: Cents;
}

/**
 * An owner who does the job is the business (B641): what they were paid and what they paid for parts
 * is kept as the business's, so their balance never moves, also when the amount is corrected later.
 */
export function splitClose(
  input: {
    amountCents: number;
    parts: PartLine[];
    paymentMethod: PaymentMethod;
    paidTo?: Party | undefined;
  },
  view: SplitView,
): Result<CloseSplit, SplitError> {
  const parts = view.techOwns
    ? input.parts.map((part) => ({ ...part, paidBy: "business" as const }))
    : input.parts;
  const paidTo = view.techOwns ? "business" : (input.paidTo ?? defaultPaidTo(input.paymentMethod));
  const techPercent = pickSplitPercent({
    job: view.jobPercent,
    jobType: view.jobTypePercent,
    tech: view.techPercent,
    business: view.businessPercent ?? DEFAULT_TECH_PERCENT,
    techOwns: view.techOwns,
  });
  const split = splitPartLines({
    amount: input.amountCents as Cents,
    parts: parts.map((part) => ({ costCents: part.costCents as Cents, paidBy: part.paidBy })),
    techPercent,
  });
  if (!split.ok) return split;
  return ok({
    parts,
    paidTo,
    techPercent,
    techShareCents: split.value.techShare,
    businessShareCents: split.value.businessShare,
    balanceChangeCents: balanceChange(split.value, paidTo),
  });
}
