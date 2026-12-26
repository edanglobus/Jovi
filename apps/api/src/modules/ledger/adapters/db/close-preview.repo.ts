// Postgres side of ClosePreviewRepo: ledger.close_preview_view (migration 20261214210500).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { ClosePreviewRepo, PreviewViewOutcome } from "../../application/ports";

const viewAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("ready"),
      tech_id: z.uuid(),
      tech_percent: z.int().nullable(),
      business_percent: z.int().nullable(),
      job_percent: z.int().nullable(),
      job_type_percent: z.int().nullable(),
      tech_owns: z.boolean(),
      tax_basis_points: z.int().nullable(),
      tech_shares_tax: z.boolean(),
    })
    .transform(
      (v): PreviewViewOutcome => ({
        outcome: "ready",
        techId: v.tech_id,
        techPercent: v.tech_percent,
        businessPercent: v.business_percent,
        jobPercent: v.job_percent,
        jobTypePercent: v.job_type_percent,
        techOwns: v.tech_owns,
        jobTaxBasisPoints: v.tax_basis_points,
        techSharesTax: v.tech_shares_tax,
      }),
    ),
  z.object({ outcome: z.enum(["not_found", "illegal"]) }),
]);

export function createClosePreviewRepo(db: Db): ClosePreviewRepo {
  return {
    view: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select ledger.close_preview_view($1, $2) as answer",
          [businessId, jobId],
        );
        return viewAnswer.parse(row?.answer);
      }),
  };
}
