// Postgres side of CorrectionPreviewRepo: jobs.correction_peek (migration 20261218230000), B240.
import { type Cents, moneyParties } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { CorrectionPeekOutcome, CorrectionPreviewRepo } from "../../application/ports";

const cents = () => z.int().transform((value) => value as Cents);

const peekAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("ready"),
      amount_cents: cents(),
      tech_share_cents: cents(),
      business_share_cents: cents(),
      tech_percent: z.int(),
      paid_to: z.enum(moneyParties),
      parts: z.array(z.object({ cost_cents: cents(), paid_by: z.enum(moneyParties) })),
    })
    .transform(
      (v): CorrectionPeekOutcome => ({
        outcome: "ready",
        peek: {
          amountCents: v.amount_cents,
          techShareCents: v.tech_share_cents,
          businessShareCents: v.business_share_cents,
          techPercent: v.tech_percent,
          paidTo: v.paid_to,
          parts: v.parts.map((p) => ({ costCents: p.cost_cents, paidBy: p.paid_by })),
        },
      }),
    ),
  z.object({ outcome: z.enum(["not_found", "illegal"]) }),
]);

export function createCorrectionPreviewRepo(db: Db): CorrectionPreviewRepo {
  return {
    peek: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.correction_peek($1, $2) as answer",
          [businessId, jobId],
        );
        return peekAnswer.parse(row?.answer);
      }),
  };
}
