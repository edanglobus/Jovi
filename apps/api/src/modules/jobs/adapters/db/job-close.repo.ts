// Postgres side of JobCloseRepo: jobs.close_view and jobs.close_job, with the idempotency key in
// the same transaction (migration 20261214040000), then jobs.save_customer_email (B124). A repeat
// reads the closed job again: jobs.closed_job (20261223050000).
import {
  closeResults,
  type JobClose,
  moneyParties,
  type PartLine,
  paymentMethods,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, type Query, utcTime } from "../../../../platform/db";
import { onceAsCaller, Refused } from "../../../../platform/idempotency";
import type { Logger } from "../../../../platform/logger";
import type {
  CloseAnswer,
  CloseMoney,
  CloseOutcome,
  CloseRequest,
  CloseWrite,
  JobCloseRepo,
  NotPaidClose,
} from "../../application/ports";
import { notPaidRow } from "./job-search.repo";
import { jobRow, saveCustomerEmail } from "./jobs.repo";

/** What jobs.close_view answers; the page of a job link reads the same core (B656). */
export const closeViewAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("ready"),
      tech_id: z.uuid(),
      tech_percent: z.int().nullable(),
      business_percent: z.int().nullable(),
      job_percent: z.int().nullable(),
      job_type_percent: z.int().nullable(),
      tech_owns: z.boolean(),
      tech_shares_tax: z.boolean(),
    })
    .transform((v) => ({
      outcome: v.outcome,
      view: {
        techId: v.tech_id,
        techPercent: v.tech_percent,
        businessPercent: v.business_percent,
        jobPercent: v.job_percent,
        jobTypePercent: v.job_type_percent,
        techOwns: v.tech_owns,
        techSharesTax: v.tech_shares_tax,
      },
    })),
  z.object({ outcome: z.enum(["not_found", "illegal"]) }),
]);

/** A saved part, for the people of the business: its cost, who paid, and the customer's price (B1008). */
export const partRow = z
  .object({
    name: z.string(),
    quantity: z.int(),
    cost_cents: z.int(),
    paid_by: z.enum(moneyParties),
    customer_cents: z.int().nullable().default(null),
  })
  .transform((p) => ({
    name: p.name,
    quantity: p.quantity,
    costCents: p.cost_cents,
    paidBy: p.paid_by,
    customerCents: p.customer_cents,
  }));

/** What jobs.customer_lines answers. */
export const customerLinesRow = z
  .object({
    job_cents: z.int(),
    service_fee_cents: z.int(),
    parts: z.array(
      z
        .object({ name: z.string(), quantity: z.int(), customer_cents: z.int() })
        .transform(({ customer_cents, ...part }) => ({ ...part, customerCents: customer_cents })),
    ),
  })
  .transform((l) => ({
    jobCents: l.job_cents,
    serviceFeeCents: l.service_fee_cents,
    parts: l.parts,
  }))
  .nullable()
  .default(null);

export const closeRow = z
  .object({
    result: z.enum(closeResults),
    closed_at: utcTime,
    closed_by: z.uuid(),
    cancel_reason: z.string().nullable(),
    not_paid: notPaidRow,
    money: z
      .object({
        amount_cents: z.int(),
        tax_basis_points: z.int().nullable(),
        tax_cents: z.int(),
        parts: z.array(partRow),
        customer_lines: customerLinesRow,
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
      notPaid: c.not_paid,
      money: c.money && {
        amountCents: c.money.amount_cents,
        taxBasisPoints: c.money.tax_basis_points,
        taxCents: c.money.tax_cents,
        totalCents: c.money.amount_cents + c.money.tax_cents,
        parts: c.money.parts,
        customerLines: c.money.customer_lines,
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

export const closedAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("closed"), job: jobRow, close: closeRow }),
  z.object({ outcome: z.enum(["not_found", "illegal", "invoice_paid"]) }),
]);

/** What jobs.closed_job and jobs.corrected_job answer: a closed job as the caller may see it now. */
const closedNowAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("found"), job: jobRow, close: closeRow }),
  z.object({ outcome: z.literal("not_found") }),
]);

/** Reads a closed job again for a repeat; refuses when the caller may not see it now. */
export async function readClosedAgain(
  query: Query,
  sql: "jobs.closed_job($1, $2)" | "jobs.corrected_job($1, $2)",
  { businessId, jobId }: { businessId: string; jobId: string },
) {
  const [row] = await query<{ answer: unknown }>(`select ${sql} as answer`, [businessId, jobId]);
  const now = closedNowAnswer.parse(row?.answer);
  if (now.outcome === "not_found") throw new Refused(now.outcome);
  return { job: now.job, close: now.close };
}

const partsJson = (parts: PartLine[]) =>
  parts.map((p) => ({
    name: p.name,
    quantity: p.quantity,
    cost_cents: p.costCents,
    paid_by: p.paidBy,
    ...(p.customerCents ? { customer_cents: p.customerCents } : {}),
  }));

const feeJson = (feeCents: number | null | undefined) =>
  feeCents ? { service_fee_cents: feeCents } : {};

/** The money in the database's snake case, for jobs.close_job. */
export const closeMoneyJson = (money: CloseMoney) =>
  JSON.stringify({
    amount_cents: money.amountCents,
    parts: partsJson(money.parts),
    ...feeJson(money.serviceFeeCents),
    payment_method: money.paymentMethod,
    paid_to: money.paidTo,
    tech_percent: money.techPercent,
    tech_share_cents: money.techShareCents,
    business_share_cents: money.businessShareCents,
    balance_change_cents: money.balanceChangeCents,
    tax_basis_points: money.taxBasisPoints,
    // No rate is no tax, not a tax of 0.
    tax_cents: money.taxBasisPoints === null ? null : money.taxCents,
    tech_shares_tax: money.techSharesTax,
  });

/** What was agreed, for jobs.close_job: it saves no money and writes no ledger move (B933). */
const agreedJson = (agreed: NotPaidClose) =>
  JSON.stringify({
    not_paid: true,
    price_cents: agreed.amountCents,
    tax_basis_points: agreed.taxBasisPoints,
    agreed_percent: agreed.techPercent,
    agreed_shares_tax: agreed.techSharesTax,
    tech_owns: agreed.techOwns,
    parts: partsJson(agreed.parts),
    ...feeJson(agreed.serviceFeeCents),
  });

const moneyOf = (write: CloseWrite) => {
  if (write.result === "customer_canceled") return null;
  return write.result === "done" ? closeMoneyJson(write.money) : agreedJson(write.agreed);
};

/** For the database a not paid close is done: only its money differs. */
const doneOrCanceled = (result: CloseRequest["result"]) =>
  result === "customer_canceled" ? result : "done";

/** A done close's customer email (B124), saved in the close's transaction. */
async function saveCloseEmail(
  query: Query,
  logger: Pick<Logger, "warn">,
  request: CloseRequest,
  write: CloseWrite,
) {
  if (write.result === "customer_canceled" || !request.customerEmail) return;
  await saveCustomerEmail(query, logger, request.businessId, request.jobId, request.customerEmail);
}

/** A done close's note for the next visit (B866), saved in the close's transaction. */
async function saveNextTimeNote(query: Query, request: CloseRequest, write: CloseWrite) {
  if (write.result === "customer_canceled" || !request.nextTimeNote) return;
  await query("select jobs.leave_next_time_note($1, $2, $3)", [
    request.businessId,
    request.jobId,
    request.nextTimeNote,
  ]);
}

type CloseRefusal = "illegal" | "job_tech_changed" | "invoice_paid";

export function createJobCloseRepo(db: Db, logger: Pick<Logger, "warn">): JobCloseRepo {
  return {
    close: async (userId, request, decide): Promise<CloseOutcome> => {
      const once = await onceAsCaller<CloseAnswer, CloseRefusal>(db, userId, request, {
        work: async (query) => {
          const [read] = await query<{ answer: unknown }>(
            "select jobs.close_view($1, $2, $3) as answer",
            [request.businessId, request.jobId, doneOrCanceled(request.result)],
          );
          const view = closeViewAnswer.parse(read?.answer);
          if (view.outcome !== "ready") throw new Refused(view.outcome);
          // The job row is locked, so this tech is also the one jobs.close_job pays (B535).
          if (request.techId !== undefined && request.techId !== view.view.techId) {
            throw new Refused("job_tech_changed");
          }
          const write = decide(view.view);
          const [saved] = await query<{ answer: unknown }>(
            "select jobs.close_job($1, $2, $3, $4::text::jsonb, $5) as answer",
            [
              request.businessId,
              request.jobId,
              doneOrCanceled(write.result),
              moneyOf(write),
              write.result === "customer_canceled" ? write.cancelReason : null,
            ],
          );
          const closed = closedAnswer.parse(saved?.answer);
          if (closed.outcome !== "closed") throw new Refused(closed.outcome);
          // Part of the once-only work, so a retry with the same key writes nothing again (B124).
          await saveCloseEmail(query, logger, request, write);
          await saveNextTimeNote(query, request, write);
          return { job: closed.job, close: closed.close };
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
