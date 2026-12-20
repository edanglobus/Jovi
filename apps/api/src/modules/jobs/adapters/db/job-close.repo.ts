// Postgres side of JobCloseRepo: jobs.close_view and jobs.close_job, with the idempotency key in
// the same transaction (migration 20261214040000), then jobs.save_customer_email (B124).
import {
  closeResults,
  closeSchema,
  type JobClose,
  jobSchema,
  moneyParties,
  paymentMethods,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, type Query, utcTime } from "../../../../platform/db";
import { onceOnly } from "../../../../platform/idempotency";
import type { Logger } from "../../../../platform/logger";
import type { CloseOutcome, CloseRequest, CloseWrite, JobCloseRepo } from "../../application/ports";
import { jobRow, saveCustomerEmail } from "./jobs.repo";
import { withJobNumber } from "./stored-job-number";

const viewAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("ready"),
      tech_id: z.uuid(),
      tech_percent: z.int().nullable(),
      business_percent: z.int().nullable(),
      job_percent: z.int().nullable(),
      job_type_percent: z.int().nullable(),
    })
    .transform((v) => ({
      outcome: v.outcome,
      view: {
        techId: v.tech_id,
        techPercent: v.tech_percent,
        businessPercent: v.business_percent,
        jobPercent: v.job_percent,
        jobTypePercent: v.job_type_percent,
      },
    })),
  z.object({ outcome: z.enum(["not_found", "illegal"]) }),
]);

export const closeRow = z
  .object({
    result: z.enum(closeResults),
    closed_at: utcTime,
    closed_by: z.uuid(),
    cancel_reason: z.string().nullable(),
    money: z
      .object({
        amount_cents: z.int(),
        parts: z.array(
          z.object({
            name: z.string(),
            quantity: z.int(),
            cost_cents: z.int(),
            paid_by: z.enum(moneyParties),
          }),
        ),
        parts_cents: z.int(),
        payment_method: z.enum(paymentMethods),
        paid_to: z.enum(moneyParties),
        tech_percent: z.int(),
        tech_share_cents: z.int(),
        business_share_cents: z.int(),
        balance_change_cents: z.int(),
      })
      .nullable(),
  })
  .transform(
    (c): JobClose => ({
      result: c.result,
      closedAt: c.closed_at,
      closedBy: c.closed_by,
      cancelReason: c.cancel_reason,
      money: c.money && {
        amountCents: c.money.amount_cents,
        parts: c.money.parts.map((p) => ({
          name: p.name,
          quantity: p.quantity,
          costCents: p.cost_cents,
          paidBy: p.paid_by,
        })),
        partsCents: c.money.parts_cents,
        paymentMethod: c.money.payment_method,
        paidTo: c.money.paid_to,
        techPercent: c.money.tech_percent,
        techShareCents: c.money.tech_share_cents,
        businessShareCents: c.money.business_share_cents,
        balanceChangeCents: c.money.balance_change_cents,
      },
    }),
  );

const closedAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("closed"), job: jobRow, close: closeRow }),
  z.object({ outcome: z.enum(["not_found", "illegal"]) }),
]);

/** A stored answer is already in the API's shape. Keys live 24 hours, so a schema change that
 * adds a required field can break only retries from that window (see withJobNumber). */
const storedAnswer = z.object({ job: jobSchema, close: closeSchema });

/** The money in the database's snake case, for jobs.close_job. */
const moneyJson = (write: CloseWrite) =>
  write.result === "done"
    ? JSON.stringify({
        amount_cents: write.money.amountCents,
        parts: write.money.parts.map((p) => ({
          name: p.name,
          quantity: p.quantity,
          cost_cents: p.costCents,
          paid_by: p.paidBy,
        })),
        payment_method: write.money.paymentMethod,
        paid_to: write.money.paidTo,
        tech_percent: write.money.techPercent,
        tech_share_cents: write.money.techShareCents,
        business_share_cents: write.money.businessShareCents,
        balance_change_cents: write.money.balanceChangeCents,
      })
    : null;

/** A done close's customer email (B124), saved in the close's transaction. */
async function saveCloseEmail(
  query: Query,
  logger: Pick<Logger, "warn">,
  request: CloseRequest,
  write: CloseWrite,
) {
  if (write.result !== "done" || !request.customerEmail) return;
  await saveCustomerEmail(query, logger, request.businessId, request.jobId, request.customerEmail);
}

/** Thrown inside the transaction to roll it back (the key claim too) with an outcome. */
class Refused extends Error {
  constructor(readonly outcome: "not_found" | "illegal") {
    super(outcome);
  }
}

export function createJobCloseRepo(db: Db, logger: Pick<Logger, "warn">): JobCloseRepo {
  return {
    close: async (userId, request, decide): Promise<CloseOutcome> => {
      try {
        const once = await db.asCaller(userId, async (query) => {
          const done = await onceOnly(
            query,
            { businessId: request.businessId, key: request.key, requestHash: request.requestHash },
            async () => {
              const [read] = await query<{ answer: unknown }>(
                "select jobs.close_view($1, $2, $3) as answer",
                [request.businessId, request.jobId, request.result],
              );
              const view = viewAnswer.parse(read?.answer);
              if (view.outcome !== "ready") throw new Refused(view.outcome);
              const write = decide(view.view);
              const [saved] = await query<{ answer: unknown }>(
                "select jobs.close_job($1, $2, $3, $4::text::jsonb, $5) as answer",
                [
                  request.businessId,
                  request.jobId,
                  write.result,
                  moneyJson(write),
                  write.result === "customer_canceled" ? write.cancelReason : null,
                ],
              );
              const closed = closedAnswer.parse(saved?.answer);
              if (closed.outcome !== "closed") throw new Refused(closed.outcome);
              // Inside onceOnly, so a retry with the same key writes nothing again (B124).
              await saveCloseEmail(query, logger, request, write);
              return { job: closed.job, close: closed.close };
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
            return { outcome: "closed", answer: once.value };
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
