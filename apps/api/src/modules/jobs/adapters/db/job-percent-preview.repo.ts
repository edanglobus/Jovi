// Postgres side of JobPercentPreviewRepo: jobs.job_percent_peek (migration 20261219163000), B187.
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobPercentPeekOutcome, JobPercentPreviewRepo } from "../../application/ports";

const peekAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("ready"),
      job_percent: z.int().nullable(),
      job_type_percent: z.int().nullable(),
      tech_owns: z.boolean(),
      tax_basis_points: z.int().nullable(),
      tech_shares_tax: z.boolean(),
      tech_percent: z.int().nullable(),
      business_percent: z.int().nullable(),
      tech_name: z.string().nullable(),
      quoted_price_cents: z.int().nullable(),
      parts_cents: z.int(),
    })
    .transform(
      (v): JobPercentPeekOutcome => ({
        outcome: "ready",
        peek: {
          jobPercent: v.job_percent,
          jobTypePercent: v.job_type_percent,
          techOwns: v.tech_owns,
          jobTaxBasisPoints: v.tax_basis_points,
          techSharesTax: v.tech_shares_tax,
          techPercent: v.tech_percent,
          businessPercent: v.business_percent,
          techName: v.tech_name,
          quotedPriceCents: v.quoted_price_cents,
          partsCents: v.parts_cents,
        },
      }),
    ),
  z.object({ outcome: z.enum(["not_found", "illegal"]) }),
]);

export function createJobPercentPreviewRepo(db: Db): JobPercentPreviewRepo {
  return {
    peek: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.job_percent_peek($1, $2) as answer",
          [businessId, jobId],
        );
        return peekAnswer.parse(row?.answer);
      }),
  };
}
