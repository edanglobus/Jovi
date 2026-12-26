// Postgres side of SettleUpsRepo: analytics.settle_ups and analytics.settle_up (migration
// 20261219100000). Customer fields never leave this file: the answer schemas drop them.
import { paymentMethods, type SettleUp } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import type { SettleUpsRepo } from "../../application/ports";

const settleUpRow = z
  .object({
    id: z.uuid(),
    business_id: z.uuid(),
    tech_id: z.uuid(),
    amount_cents: z.int(),
    entry_count: z.int(),
    closed_at: z.string(),
    closed_by: z.uuid().nullable(),
    tech_name: z.string().nullable(),
    jobs: z.int(),
    first_move_at: utcTime,
  })
  .transform((s): { at: string; settleUp: SettleUp } => ({
    at: s.closed_at,
    settleUp: {
      id: s.id,
      businessId: s.business_id,
      techId: s.tech_id,
      amountCents: s.amount_cents,
      entryCount: s.entry_count,
      closedAt: new Date(s.closed_at).toISOString(),
      closedBy: s.closed_by,
      techName: s.tech_name,
      jobs: s.jobs,
      firstMoveAt: s.first_move_at,
    },
  }));

const pageAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("not_found") }),
  z
    .object({
      outcome: z.literal("ok"),
      time_zone: z.string(),
      techs: z.array(
        z
          .object({ tech_id: z.uuid(), name: z.string().nullable() })
          .transform((t) => ({ techId: t.tech_id, name: t.name })),
      ),
      items: z.array(settleUpRow),
    })
    .transform((a) => ({
      outcome: "ok" as const,
      timeZone: a.time_zone,
      techs: a.techs,
      rows: a.items,
    })),
]);

const jobRow = z
  .object({
    job_id: z.uuid(),
    number: z.int(),
    job_type: z.string(),
    closed_at: utcTime.nullable(),
    payment_method: z.enum(paymentMethods).nullable(),
    amount_cents: z.int().nullable(),
    // Left out by a database from before B721.
    tax_cents: z.int().nullish(),
    status: z.string(),
    parts_paid_cents: z.int(),
    tech_share_cents: z.int().nullable(),
  })
  .transform((j) => ({
    jobId: j.job_id,
    number: j.number,
    jobType: j.job_type,
    closedAt: j.closed_at,
    paymentMethod: j.payment_method,
    amountCents: j.amount_cents,
    taxCents: j.tax_cents,
    status: j.status,
    partsPaidCents: j.parts_paid_cents,
    techShareCents: j.tech_share_cents,
  }));

const oneAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("not_found") }),
  z.object({
    outcome: z.literal("ok"),
    time_zone: z.string(),
    closed_by_name: z.string().nullable(),
    settle_up: settleUpRow,
    jobs: z.array(jobRow),
  }),
]);

export function createSettleUpsRepo(db: Db): SettleUpsRepo {
  return {
    page: (userId, request) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.settle_ups($1, $2, $3, $4, $5) as answer",
          [
            request.businessId,
            request.techId,
            request.before?.at ?? null,
            request.before?.id ?? null,
            request.rows,
          ],
        );
        return pageAnswer.parse(row?.answer);
      }),
    one: (userId, businessId, settlementId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.settle_up($1, $2) as answer",
          [businessId, settlementId],
        );
        const answer = oneAnswer.parse(row?.answer);
        if (answer.outcome === "not_found") return null;
        return {
          timeZone: answer.time_zone,
          closedByName: answer.closed_by_name,
          settleUp: answer.settle_up.settleUp,
          jobs: answer.jobs,
        };
      }),
  };
}
