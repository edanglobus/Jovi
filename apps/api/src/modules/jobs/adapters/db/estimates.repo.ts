// Postgres side of EstimatesRepo: jobs.create_estimate, job_estimate, estimate, edit_estimate,
// send_estimate, revise_estimate (migration 20261222140000), decide_estimate (20261224020000),
// decide_estimate_by_hand (20261223120000), estimate_inbox (20261224000000) and resend_estimate
// (20261224080000), with the
// Idempotency-Key claimed in the write's own transaction.
import {
  type Estimate,
  estimateDecidedHow,
  estimateDecisions,
  estimateStatuses,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, type Query, utcTime } from "../../../../platform/db";
import { documentEmailLimits } from "../../../../platform/document-email-limits";
import { rateLimited } from "../../../../platform/errors";
import { onceAsCaller, Refused } from "../../../../platform/idempotency";
import { type RateLimits, retryAfterSeconds } from "../../../../platform/rate-limit";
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
    email_failed_at: utcTime.nullable(),
    email_changed: z.boolean(),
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
      emailFailedAt: e.email_failed_at,
      emailChanged: e.email_changed,
      decidedAt: e.decided_at,
      decidedHow: e.decided_how,
      decidedBy: e.decided_by,
    }),
  );

/** What the write functions answer when they saved: the outcome names the write. */
const saved = new Set(["created", "edited", "sent", "resent", "revised", "decided"]);
const writeOutcome = z.object({ outcome: z.string() });
const writeAnswer = z.object({ estimate: estimateRow });

const readAnswer = z.union([
  z.object({ outcome: z.literal("found"), estimate: estimateRow }),
  z.object({ outcome: z.literal("not_found") }),
]);

const foundEstimate = (answer: unknown) => {
  const read = readAnswer.parse(answer);
  return read.outcome === "found" ? read.estimate : null;
};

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
      "email_changed",
      "not_found",
    ]),
  }),
]);

/** What a repeat needs of the first answer. */
const storedAnswer = z.object({ estimate: z.object({ id: z.uuid() }) });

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

/**
 * Tells the database that this API sends the estimate email and knows its notices and its refusal
 * (B333); it holds them back from the version before. For the rest of the transaction.
 */
const sayEmailsEstimates = (query: Query) =>
  query("select set_config('jobs.emails_estimates', 'on', true)");

/** Runs one write function; a refusal throws, so nothing it did (or the key) is kept. */
async function write(query: Query, sql: string, params: unknown[]) {
  const [row] = await query<{ answer: unknown }>(sql, params);
  const { outcome } = writeOutcome.parse(row?.answer);
  if (!saved.has(outcome)) throw new Refused(outcome);
  return writeAnswer.parse(row?.answer).estimate;
}

/** The estimate as the caller may see it now. */
async function readById(query: Query, businessId: string, estimateId: string) {
  const [row] = await query<{ answer: unknown }>("select jobs.estimate($1, $2) as answer", [
    businessId,
    estimateId,
  ]);
  return foundEstimate(row?.answer);
}

async function once<R extends string>(
  db: Db,
  userId: string,
  scope: { businessId: string } & OnceRequest,
  sql: string,
  params: unknown[],
  /** In the write's transaction, the first time only: its throw undoes the write. */
  afterWrite?: (query: Query, estimate: Estimate) => Promise<void>,
): Promise<OnceEstimateOutcome<R>> {
  const done = await onceAsCaller<{ estimate: Estimate }, R>(db, userId, scope, {
    work: async (query) => {
      await sayEmailsEstimates(query);
      const estimate = await write(query, sql, params);
      await afterWrite?.(query, estimate);
      return { estimate };
    },
    readAgain: async (query, stored) => {
      const { id } = storedAnswer.parse(stored).estimate;
      const estimate = await readById(query, scope.businessId, id);
      if (!estimate) throw new Refused("not_found");
      return { estimate };
    },
  });
  return done.ok
    ? { outcome: "done", estimate: done.value.value.estimate }
    : { outcome: done.error };
}

export function createEstimatesRepo(db: Db, rateLimits: RateLimits): EstimatesRepo {
  /** Counts one email to the customer. Throws 429 when full, so the send is undone. */
  const countEmail =
    (userId: string) =>
    async (query: Query, { id, businessId, jobId }: Estimate) => {
      const [row] = await query<{ inbox: string | null }>(
        "select jobs.estimate_inbox($1, $2) as inbox",
        [businessId, id],
      );
      // An email is never sent uncounted.
      if (!row?.inbox) throw new Error("A sent estimate has no inbox to count");
      const full = await rateLimits.take(
        documentEmailLimits("estimate", { userId, businessId, jobId, inbox: row.inbox }),
        query,
      );
      if (full) throw rateLimited(full.name, retryAfterSeconds(full.waitMs));
    };
  const read = async (userId: string, sql: string, params: unknown[]) => {
    const [row] = await db.asCaller(userId, (query) => query<{ answer: unknown }>(sql, params));
    return foundEstimate(row?.answer);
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
      db.asCaller(userId, (query) => readById(query, businessId, estimateId)),
    edit: async (userId, { businessId, estimateId, updatedAt, changes }) => {
      try {
        const estimate = await db.asCaller(userId, (query) =>
          write(query, "select jobs.edit_estimate($1, $2, $3::text::jsonb, $4) as answer", [
            businessId,
            estimateId,
            changesJson(changes),
            updatedAt ?? null,
          ]),
        );
        return { outcome: "done", estimate };
      } catch (error) {
        if (error instanceof Refused) {
          return { outcome: error.code } as EstimateOutcome<EditEstimateRefusal>;
        }
        throw error;
      }
    },
    send: (userId, { businessId, estimateId, updatedAt, key, requestHash }) =>
      once(
        db,
        userId,
        { businessId, key, requestHash },
        "select jobs.send_estimate($1, $2, $3) as answer",
        [businessId, estimateId, updatedAt ?? null],
        countEmail(userId),
      ),
    // Counted also when the database had nothing to send: skipping it would tell a tech what the
    // marks hide from them (B435).
    resend: (userId, { businessId, estimateId, key, requestHash }) =>
      once(
        db,
        userId,
        { businessId, key, requestHash },
        "select jobs.resend_estimate($1, $2) as answer",
        [businessId, estimateId],
        countEmail(userId),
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
      { businessId, estimateId, decision, how, totalCents, updatedAt, key, requestHash },
    ) =>
      once(
        db,
        userId,
        { businessId, key, requestHash },
        "select jobs.decide_estimate_by_hand($1, $2, $3, $4, $5, $6) as answer",
        [businessId, estimateId, decision, how, totalCents, updatedAt ?? null],
      ),
    decide: async (businessId, estimateId, decision, inbox) => {
      const [row] = await db.asSystem(async (query) => {
        await sayEmailsEstimates(query);
        return query<{ answer: unknown }>("select jobs.decide_estimate($1, $2, $3, $4) as answer", [
          businessId,
          estimateId,
          decision,
          inbox,
        ]);
      });
      return decideAnswer.parse(row?.answer);
    },
  };
}
