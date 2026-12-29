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
  taxOf,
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
 * Negative: the tech owes the business. Whoever holds the money owes the other side its share; the
 * tech also hands over the tax (B718): a tech who shares it has their part inside their share.
 */
export function balanceChange(split: JobSplit, collectedBy: Party, taxCents: number): Cents {
  return (collectedBy === "tech" ? 0 - split.businessShare - taxCents : split.techShare) as Cents;
}

/** One part line's cost and who paid it (glossary "Part line"). */
export interface PartCost {
  costCents: Cents;
  paidBy: Party;
}

/**
 * splitJob for part lines with their own payers (B16): the rest is split as if the business paid
 * every part, then the tech's own parts go back to the tech. Same shares as splitJob when one
 * party paid them all. `sharedTaxCents` (B718) counts for the tech's percent only: the two shares
 * still add up to the amount.
 */
export function splitPartLines(input: {
  amount: Cents;
  parts: readonly PartCost[];
  techPercent: number;
  sharedTaxCents?: number;
}): Result<JobSplit, SplitError> {
  if (input.parts.some((part) => !Number.isSafeInteger(part.costCents))) {
    return err("amount_not_cents");
  }
  const total = (paidBy?: Party) =>
    input.parts
      .filter((part) => !paidBy || part.paidBy === paidBy)
      .reduce((sum, part) => sum + part.costCents, 0) as Cents;
  const sharedTax = input.sharedTaxCents ?? 0;
  const split = splitJob({
    amount: (input.amount + sharedTax) as Cents,
    partsCents: total(),
    partsPaidBy: "business",
    techPercent: input.techPercent,
  });
  if (!split.ok) return split;
  const techParts = total("tech");
  return ok({
    techShare: (split.value.techShare + techParts) as Cents,
    businessShare: (split.value.businessShare - sharedTax - techParts) as Cents,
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
  /** The business splits the tax like the price; false: it keeps it all. */
  techSharesTax: boolean;
}

/** The percent the close uses for this job. */
export const percentOf = (view: SplitView): number =>
  pickSplitPercent({
    job: view.jobPercent,
    jobType: view.jobTypePercent,
    tech: view.techPercent,
    business: view.businessPercent ?? DEFAULT_TECH_PERCENT,
    techOwns: view.techOwns,
  });

/** A price split before the job is closed. `businessKeepsCents` is after the parts, before tax. */
export interface QuoteSplit {
  netCents: Cents;
  techCutCents: Cents;
  businessKeepsCents: Cents;
}

/** Same rounding as the close: parts paid back first, the tech's part rounds toward zero. */
export function splitQuote(input: {
  priceCents: number;
  partsCents: number;
  techPercent: number;
  taxBasisPoints: number | null;
  techSharesTax: boolean;
}): QuoteSplit {
  const { priceCents, partsCents, techPercent, taxBasisPoints, techSharesTax } = input;
  const sharedTax = techSharesTax ? taxOf(priceCents as Cents, taxBasisPoints) : 0;
  const split = splitJob({
    amount: (priceCents + sharedTax) as Cents,
    partsCents: partsCents as Cents,
    partsPaidBy: "business",
    techPercent,
  });
  // The contract and the database allow only whole cents and whole percents 0-100: our bug.
  if (!split.ok) throw new Error(`quote split failed: ${split.error}`);
  const netCents = (priceCents - partsCents) as Cents;
  const techCutCents = split.value.techShare;
  return { netCents, techCutCents, businessKeepsCents: (netCents - techCutCents) as Cents };
}

/** The money of a done close, the same for the close and its preview. */
export interface CloseSplit {
  parts: PartLine[];
  paidTo: Party;
  techPercent: number;
  techShareCents: Cents;
  businessShareCents: Cents;
  balanceChangeCents: Cents;
  taxBasisPoints: number | null;
  taxCents: Cents;
  techSharesTax: boolean;
}

/** An owner who does the job is the business: the parts they paid are the business's. */
export const keptParts = (
  parts: PartLine[],
  { techOwns }: Pick<SplitView, "techOwns">,
): PartLine[] =>
  techOwns ? parts.map((part) => ({ ...part, paidBy: "business" as const })) : parts;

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
    /** Left out: no tax. An app from before B718 asks for all the customer paid and sends none. */
    taxBasisPoints?: number | null | undefined;
  },
  view: SplitView,
): Result<CloseSplit, SplitError> {
  const parts = keptParts(input.parts, view);
  const paidTo = view.techOwns ? "business" : (input.paidTo ?? defaultPaidTo(input.paymentMethod));
  const techPercent = percentOf(view);
  const taxBasisPoints = input.taxBasisPoints ?? null;
  const taxCents = taxOf(input.amountCents as Cents, taxBasisPoints);
  const split = splitPartLines({
    amount: input.amountCents as Cents,
    parts: parts.map((part) => ({ costCents: part.costCents as Cents, paidBy: part.paidBy })),
    techPercent,
    sharedTaxCents: view.techSharesTax ? taxCents : 0,
  });
  if (!split.ok) return split;
  return ok({
    parts,
    paidTo,
    techPercent,
    techShareCents: split.value.techShare,
    businessShareCents: split.value.businessShare,
    balanceChangeCents: balanceChange(split.value, paidTo, taxCents),
    taxBasisPoints,
    taxCents,
    techSharesTax: view.techSharesTax,
  });
}
