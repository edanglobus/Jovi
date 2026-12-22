// Postgres side of EstimatesRepo: jobs.create_estimate, job_estimate, estimate, edit_estimate,
// send_estimate, revise_estimate (migration 20261222140000), decide_estimate and
// decide_estimate_by_hand (20261223000000), with the Idempotency-Key claimed in the write's own
// transaction.
import {
  type Estimate,
  estimateDecidedHow,
  estimateDecisions,
  estimateSchema,
  estimateStatuses,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, type Query, utcTime } from "../../../../platform/db";
import { onceOnly } from "../../../../platform/idempotency";
import type {
  DecideEstimateOutcome,
  EditEstimateRefusal,
  EstimateChanges,
  EstimateOutcome,
  EstimatesRepo,
  OnceEstimateOutcome,
  OnceRequest,
} from "../../application/ports";

const estimateRow = z
  .object({
    id: z.uuid(),
    business_id: z.uuid(),
    job_id: z.uuid(),
    number: z.int(),
    version: z.int(),
    previous_version_id: z.uuid().nullable(),
    status: z.enum(estimateStatuses),
    lines: z.array(
      z.object({
        text: z.string(),
        quantity: z.int(),
        unit_cents: z.int(),
        total_cents: z.int(),
      }),
    ),
    subtotal_cents: z.int(),
    tax_basis_points: z.int(),
    tax_cents: z.int(),
    total_cents: z.int(),
    valid_days: z.int(),
    note: z.string().nullable(),
    created_at: utcTime,
    updated_at: utcTime,
    sent_at: utcTime.nullable(),
    valid_until: utcTime.nullable(),
    decided_at: utcTime.nullable(),
    decided_how: z.enum(estimateDecidedHow).nullable(),
    decided_by: z.uuid().nullable(),
  })
  .transform(
    (e): Estimate => ({
      id: e.id,
      businessId: e.business_id,
      jobId: e.job_id,
      number: e.number,
      version: e.version,
      previousVersionId: e.previous_version_id,
      status: e.status,
      lines: e.lines.map((l) => ({
        text: l.text,
        quantity: l.quantity,
        unitCents: l.unit_cents,
        totalCents: l.total_cents,
      })),
      subtotalCents: e.subtotal_cents,
      taxBasisPoints: e.tax_basis_points,
      taxCents: e.tax_cents,
      totalCents: e.total_cents,
      validDays: e.valid_days,
      note: e.note,
      createdAt: e.created_at,
      updatedAt: e.updated_at,
      sentAt: e.sent_at,
      validUntil: e.valid_until,
      decidedAt: e.decided_at,
      decidedHow: e.decided_how,
      decidedBy: e.decided_by,
    }),
  );

/** What the write functions answer when they saved: the outcome names the write. */
const saved = new Set(["created", "edited", "sent", "revised", "decided"]);
const writeOutcome = z.object({ outcome: z.string() });
const writeAnswer = z.object({ estimate: estimateRow });

const readAnswer = z.union([
  z.object({ outcome: z.literal("found"), estimate: estimateRow }),
  z.object({ outcome: z.literal("not_found") }),
]);

const decideAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("decided"),
      estimate_id: z.uuid(),
      decision: z.enum(estimateDecisions),
      decided_at: utcTime,
    })
    .transform(
      (d): DecideEstimateOutcome => ({
        outcome: d.outcome,
        estimateId: d.estimate_id,
        decision: d.decision,
        decidedAt: d.decided_at,
      }),
    ),
  z.object({
    outcome: z.enum([
      "already_decided",
      "not_sent",
      "replaced",
      "expired",
      "job_closed",
      "not_found",
    ]),
  }),
]);

/** A stored answer is already in the API's shape. One from before B385 lacks the last two. */
const { decidedHow, decidedBy } = estimateSchema.shape;
const storedAnswer = z.object({
  estimate: estimateSchema.extend({
    decidedHow: decidedHow.default(null),
    decidedBy: decidedBy.default(null),
  }),
});

/** The changes in the database's snake case; keys the person left out stay out. */
const changesJson = (changes: EstimateChanges) =>
  JSON.stringify({
    ...(changes.lines && {
      lines: changes.lines.map((l) => ({
        text: l.text,
        quantity: l.quantity,
        unit_cents: l.unitCents,
      })),
    }),
    ...(changes.taxBasisPoints !== undefined && { tax_basis_points: changes.taxBasisPoints }),
    ...(changes.validDays !== undefined && { valid_days: changes.validDays }),
    ...(changes.note !== undefined && { note: changes.note }),
  });

/** Thrown inside the transaction to roll it back, the key claim too. */
class Refused extends Error {
  constructor(readonly outcome: string) {
    super(outcome);
  }
}

/** Runs one write function; a refusal throws, so nothing it did (or the key) is kept. */
async function write(query: Query, sql: string, params: unknown[]) {
  const [row] = await query<{ answer: unknown }>(sql, params);
  const { outcome } = writeOutcome.parse(row?.answer);
  if (!saved.has(outcome)) throw new Refused(outcome);
  return writeAnswer.parse(row?.answer).estimate;
}

const isRefusedByDb = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error && error.code === "42501";

async function once<R extends string>(
  db: Db,
  userId: string,
  scope: { businessId: string } & OnceRequest,
  sql: string,
  params: unknown[],
): Promise<OnceEstimateOutcome<R>> {
  try {
    const done = await db.asCaller(userId, async (query) => {
      let claimed = false;
      try {
        return await onceOnly(query, scope, async () => {
          claimed = true;
          return { estimate: await write(query, sql, params) };
        });
      } catch (error) {
        // The key claim refuses (42501) only a caller who is not a member now, e.g. removed
        // after their token was issued: that is not_found, like every other estimate call.
        if (!claimed && isRefusedByDb(error)) throw new Refused("not_found");
        throw error;
      }
    });
    if (done.outcome === "reused") return { outcome: "idempotency_key_reused" };
    if (done.outcome === "first") return { outcome: "done", estimate: done.value.estimate };
    return { outcome: "done", estimate: storedAnswer.parse(done.answer).estimate };
  } catch (error) {
    if (error instanceof Refused) return { outcome: error.outcome as R };
    throw error;
  }
}

export function createEstimatesRepo(db: Db): EstimatesRepo {
  const read = async (userId: string, sql: string, params: unknown[]) => {
    const [row] = await db.asCaller(userId, (query) => query<{ answer: unknown }>(sql, params));
    const answer = readAnswer.parse(row?.answer);
    return answer.outcome === "found" ? answer.estimate : null;
  };
  return {
    create: (userId, { businessId, jobId, changes, key, requestHash }) =>
      once(
        db,
        userId,
        { businessId, key, requestHash },
        // $3::text::jsonb: the driver would send a bound string as one JSON string (learnings).
        "select jobs.create_estimate($1, $2, $3::text::jsonb) as answer",
        [businessId, jobId, changesJson(changes)],
      ),
    forJob: (userId, businessId, jobId) =>
      read(userId, "select jobs.job_estimate($1, $2) as answer", [businessId, jobId]),
    byId: (userId, businessId, estimateId) =>
      read(userId, "select jobs.estimate($1, $2) as answer", [businessId, estimateId]),
    edit: async (userId, { businessId, estimateId, changes }) => {
      try {
        const estimate = await db.asCaller(userId, (query) =>
          write(query, "select jobs.edit_estimate($1, $2, $3::text::jsonb) as answer", [
            businessId,
            estimateId,
            changesJson(changes),
          ]),
        );
        return { outcome: "done", estimate };
      } catch (error) {
        if (error instanceof Refused) {
          return { outcome: error.outcome } as EstimateOutcome<EditEstimateRefusal>;
        }
        throw error;
      }
    },
    send: (userId, { businessId, estimateId, key, requestHash }) =>
      once(
        db,
        userId,
        { businessId, key, requestHash },
        "select jobs.send_estimate($1, $2) as answer",
        [businessId, estimateId],
      ),
    revise: (userId, { businessId, estimateId, key, requestHash }) =>
      once(
        db,
        userId,
        { businessId, key, requestHash },
        "select jobs.revise_estimate($1, $2) as answer",
        [businessId, estimateId],
      ),
    decideByHand: (
      userId,
      { businessId, estimateId, decision, how, totalCents, key, requestHash },
    ) =>
      once(
        db,
        userId,
        { businessId, key, requestHash },
        "select jobs.decide_estimate_by_hand($1, $2, $3, $4, $5) as answer",
        [businessId, estimateId, decision, how, totalCents],
      ),
    decide: async (businessId, estimateId, decision) => {
      const [row] = await db.asSystem((query) =>
        query<{ answer: unknown }>("select jobs.decide_estimate($1, $2, $3) as answer", [
          businessId,
          estimateId,
          decision,
        ]),
      );
      return decideAnswer.parse(row?.answer);
    },
  };
}
