// An open job's money as Postgres answers it, for the board (B897) and an offer (B898).
import { z } from "zod";
import type { OpenMoney } from "../../application/ports";

/** jobs.left_today and jobs.offer_money add the price and more of their own. */
export const openMoneyRow = z.object({
  parts_cents: z.int(),
  tax_basis_points: z.int().nullable(),
  job_percent: z.int().nullable(),
  job_type_percent: z.int().nullable(),
  tech_percent: z.int().nullable(),
  business_percent: z.int().nullable(),
  tech_owns: z.boolean(),
  tech_shares_tax: z.boolean(),
});

export const openMoneyOf = <Price extends number | null>(
  r: z.infer<typeof openMoneyRow> & { price_cents: Price },
): OpenMoney<Price> => ({
  priceCents: r.price_cents,
  partsCents: r.parts_cents,
  taxBasisPoints: r.tax_basis_points,
  jobPercent: r.job_percent,
  jobTypePercent: r.job_type_percent,
  techPercent: r.tech_percent,
  businessPercent: r.business_percent,
  techOwns: r.tech_owns,
  techSharesTax: r.tech_shares_tax,
});
