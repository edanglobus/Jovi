// Postgres side of JobMarkPaidRepo: jobs.mark_paid_view and jobs.mark_paid, with the idempotency key
// in the same transaction (migration 20270104000000). A repeat reads the job again: jobs.closed_job.
import { moneyParties } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import { onceAsCaller, Refused } from "../../../../platform/idempotency";
import type { CloseAnswer, JobMarkPaidRepo } from "../../application/ports";
import { closedAnswer, closeMoneyJson, readClosedAgain } from "./job-close.repo";

const viewAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("ready"),
      tech_percent: z.int(),
      tech_shares_tax: z.boolean(),
      tech_owns: z.boolean(),
      tax_basis_points: z.int().nullable(),
      parts: z.array(
        z.object({
          name: z.string(),
          quantity: z.int(),
          cost_cents: z.int(),
          paid_by: z.enum(moneyParties),
        }),
      ),
    })
    .transform((v) => ({
      outcome: v.outcome,
      view: {
        techPercent: v.tech_percent,
        techSharesTax: v.tech_shares_tax,
        techOwns: v.tech_owns,
        taxBasisPoints: v.tax_basis_points,
        parts: v.parts.map((p) => ({
          name: p.name,
          quantity: p.quantity,
          costCents: p.cost_cents,
          paidBy: p.paid_by,
        })),
      },
    })),
  z.object({ outcome: z.enum(["not_found", "illegal"]) }),
]);

type Refusal = "illegal" | "parts_above_amount_not_confirmed";

export function createJobMarkPaidRepo(db: Db): JobMarkPaidRepo {
  return {
    markPaid: async (userId, request, decide) => {
      const once = await onceAsCaller<CloseAnswer, Refusal>(db, userId, request, {
        work: async (query) => {
          const [read] = await query<{ answer: unknown }>(
            "select jobs.mark_paid_view($1, $2) as answer",
            [request.businessId, request.jobId],
          );
          const view = viewAnswer.parse(read?.answer);
          if (view.outcome !== "ready") throw new Refused(view.outcome);
          const money = decide(view.view);
          if ("refused" in money) throw new Refused(money.refused);
          const [saved] = await query<{ answer: unknown }>(
            "select jobs.mark_paid($1, $2, $3::text::jsonb) as answer",
            [request.businessId, request.jobId, closeMoneyJson(money)],
          );
          const paid = closedAnswer.parse(saved?.answer);
          if (paid.outcome !== "closed") throw new Refused(paid.outcome);
          return { job: paid.job, close: paid.close };
        },
        readAgain: (query) => readClosedAgain(query, "jobs.closed_job($1, $2)", request),
      });
      if (once.ok) {
        const { first, value } = once.value;
        return { outcome: first ? "closed" : "repeat", answer: value };
      }
      return { outcome: once.error === "idempotency_key_reused" ? "reused" : once.error };
    },
  };
}
