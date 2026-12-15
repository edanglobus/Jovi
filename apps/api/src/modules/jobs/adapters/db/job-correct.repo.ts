// Postgres side of JobCorrectRepo: jobs.correct_view and jobs.correct_amount, with the
// idempotency key in the same transaction (migration 20261214060000).
import { type Cents, closeSchema, jobSchema, moneyParties } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import { onceOnly } from "../../../../platform/idempotency";
import type { Logger } from "../../../../platform/logger";
import type { CorrectMoney, CorrectOutcome, JobCorrectRepo } from "../../application/ports";
import { closeRow } from "./job-close.repo";
import { jobRow } from "./jobs.repo";
import { withJobNumber } from "./stored-job-number";

const viewAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("ready"),
      tech_percent: z.int(),
      paid_to: z.enum(moneyParties),
      parts: z.array(z.object({ cost_cents: z.int(), paid_by: z.enum(moneyParties) })),
    })
    .transform((v) => ({
      outcome: v.outcome,
      view: {
        techPercent: v.tech_percent,
        paidTo: v.paid_to,
        parts: v.parts.map((p) => ({ costCents: p.cost_cents as Cents, paidBy: p.paid_by })),
      },
    })),
  z.object({ outcome: z.enum(["not_found", "illegal", "settled"]) }),
]);

const correctedAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("corrected"),
    job: jobRow,
    close: closeRow,
    correction_cents: z.int(),
  }),
  z.object({ outcome: z.enum(["not_found", "illegal", "settled"]) }),
]);

/** A stored answer is already in the API's shape (keys live 24 hours). */
const storedAnswer = z
  .object({ job: jobSchema, close: closeSchema, correctionCents: z.int() })
  .transform((a) => ({ ...a, correctionCents: a.correctionCents as Cents }));

const moneyJson = (money: CorrectMoney) =>
  JSON.stringify({
    amount_cents: money.amountCents,
    tech_share_cents: money.techShareCents,
    business_share_cents: money.businessShareCents,
    balance_change_cents: money.balanceChangeCents,
  });

/** Thrown inside the transaction to roll it back (the key claim too) with an outcome. */
class Refused extends Error {
  constructor(readonly outcome: "not_found" | "illegal" | "settled") {
    super(outcome);
  }
}

export function createJobCorrectRepo(db: Db, logger: Pick<Logger, "warn">): JobCorrectRepo {
  return {
    correct: async (userId, request, decide): Promise<CorrectOutcome> => {
      try {
        const once = await db.asCaller(userId, async (query) => {
          const done = await onceOnly(
            query,
            { businessId: request.businessId, key: request.key, requestHash: request.requestHash },
            async () => {
              const [read] = await query<{ answer: unknown }>(
                "select jobs.correct_view($1, $2) as answer",
                [request.businessId, request.jobId],
              );
              const view = viewAnswer.parse(read?.answer);
              if (view.outcome !== "ready") throw new Refused(view.outcome);
              const [saved] = await query<{ answer: unknown }>(
                "select jobs.correct_amount($1, $2, $3::text::jsonb) as answer",
                [request.businessId, request.jobId, moneyJson(decide(view.view))],
              );
              const corrected = correctedAnswer.parse(saved?.answer);
              if (corrected.outcome !== "corrected") throw new Refused(corrected.outcome);
              return {
                job: corrected.job,
                close: corrected.close,
                correctionCents: corrected.correction_cents as Cents,
              };
            },
          );
          if (done.outcome !== "repeat") return done;
          const answer = await withJobNumber(
            query,
            logger,
            request.businessId,
            request.key,
            done.answer,
          );
          return { ...done, answer };
        });
        switch (once.outcome) {
          case "first":
            return { outcome: "corrected", answer: once.value };
          case "repeat":
            return { outcome: "repeat", answer: storedAnswer.parse(once.answer) };
          case "reused":
            return { outcome: "reused" };
        }
      } catch (error) {
        if (error instanceof Refused) return { outcome: error.outcome };
        throw error;
      }
    },
  };
}
