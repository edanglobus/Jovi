// Postgres side of JobCorrectRepo: jobs.correct_view and jobs.correct_amount, with the
// idempotency key in the same transaction (migration 20261214060000). A repeat reads the job again:
// jobs.corrected_job (20261223050000).
import { type Cents, moneyParties } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import { onceAsCaller, Refused } from "../../../../platform/idempotency";
import type {
  CorrectAnswer,
  CorrectMoney,
  CorrectOutcome,
  JobCorrectRepo,
} from "../../application/ports";
import { closeRow, readClosedAgain } from "./job-close.repo";
import { jobRow } from "./jobs.repo";

const viewAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("ready"),
      tech_percent: z.int(),
      paid_to: z.enum(moneyParties),
      tax_basis_points: z.int().nullable(),
      tech_shares_tax: z.boolean(),
      parts: z.array(z.object({ cost_cents: z.int(), paid_by: z.enum(moneyParties) })),
    })
    .transform((v) => ({
      outcome: v.outcome,
      view: {
        techPercent: v.tech_percent,
        paidTo: v.paid_to,
        taxBasisPoints: v.tax_basis_points,
        techSharesTax: v.tech_shares_tax,
        parts: v.parts.map((p) => ({ costCents: p.cost_cents as Cents, paidBy: p.paid_by })),
      },
    })),
  z.object({ outcome: z.enum(["not_found", "illegal"]) }),
]);

const correctedAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("corrected"),
    job: jobRow,
    close: closeRow,
    correction_cents: z.int(),
  }),
  z.object({ outcome: z.enum(["not_found", "illegal"]) }),
]);

/** What a repeat needs of the first answer: what this request wrote, which no table row names. */
const storedAnswer = z.object({ correctionCents: z.int() });

const moneyJson = (money: CorrectMoney, reason: string) =>
  JSON.stringify({
    reason,
    amount_cents: money.amountCents,
    tax_basis_points: money.taxBasisPoints,
    tech_percent: money.techPercent,
    tech_share_cents: money.techShareCents,
    business_share_cents: money.businessShareCents,
    balance_change_cents: money.balanceChangeCents,
  });

export function createJobCorrectRepo(db: Db): JobCorrectRepo {
  return {
    correct: async (userId, request, decide): Promise<CorrectOutcome> => {
      type Refusal = "illegal" | "parts_above_amount_not_confirmed";
      const once = await onceAsCaller<CorrectAnswer, Refusal>(db, userId, request, {
        work: async (query) => {
          const [read] = await query<{ answer: unknown }>(
            "select jobs.correct_view($1, $2) as answer",
            [request.businessId, request.jobId],
          );
          const view = viewAnswer.parse(read?.answer);
          if (view.outcome !== "ready") throw new Refused(view.outcome);
          const money = decide(view.view);
          if ("refused" in money) throw new Refused(money.refused);
          const [saved] = await query<{ answer: unknown }>(
            "select jobs.correct_amount($1, $2, $3::text::jsonb) as answer",
            [request.businessId, request.jobId, moneyJson(money, request.reason)],
          );
          const corrected = correctedAnswer.parse(saved?.answer);
          if (corrected.outcome !== "corrected") throw new Refused(corrected.outcome);
          return {
            job: corrected.job,
            close: corrected.close,
            correctionCents: corrected.correction_cents as Cents,
          };
        },
        readAgain: async (query, stored) => ({
          ...(await readClosedAgain(query, "jobs.corrected_job($1, $2)", request)),
          correctionCents: storedAnswer.parse(stored).correctionCents as Cents,
        }),
      });
      if (once.ok) {
        const { first, value } = once.value;
        return { outcome: first ? "corrected" : "repeat", answer: value };
      }
      return { outcome: once.error === "idempotency_key_reused" ? "reused" : once.error };
    },
  };
}
