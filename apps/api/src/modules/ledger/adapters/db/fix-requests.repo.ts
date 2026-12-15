// Postgres side of FixRequestsRepo: ledger.job_line, ask_fix and fix_requests_page
// (migration 20261215103000).
import { type FixRequest, fixReasons, fixRequestSchema, type JobLine } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import { onceOnly } from "../../../../platform/idempotency";
import type { AskFixOutcome, FixRequestsRepo } from "../../application/ports";

const fixRequestRow = z
  .object({
    id: z.uuid(),
    business_id: z.uuid(),
    job_id: z.uuid(),
    job_number: z.int(),
    job_type_name: z.string(),
    tech_id: z.uuid(),
    tech_name: z.string().nullable(),
    reason: z.enum(fixReasons),
    note: z.string().nullable(),
    created_at: z.string(),
    answered_at: z.string().nullable(),
  })
  .transform((f) => ({
    fixRequest: {
      id: f.id,
      businessId: f.business_id,
      jobId: f.job_id,
      jobNumber: f.job_number,
      jobTypeName: f.job_type_name,
      techId: f.tech_id,
      techName: f.tech_name,
      reason: f.reason,
      note: f.note,
      createdAt: utcTime.parse(f.created_at),
      answeredAt: f.answered_at === null ? null : utcTime.parse(f.answered_at),
    } satisfies FixRequest,
    at: f.created_at,
  }));

const lineAnswer = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("ok"),
    line: z
      .object({
        job_id: z.uuid(),
        business_name: z.string(),
        job_number: z.int(),
        job_type_name: z.string(),
        amount_cents: z.int(),
        tech_percent: z.int(),
        line_cents: z.int(),
        owner_name: z.string().nullable(),
        open_fix_request: fixRequestRow.nullable(),
      })
      .transform(
        (l): JobLine => ({
          jobId: l.job_id,
          businessName: l.business_name,
          jobNumber: l.job_number,
          jobTypeName: l.job_type_name,
          amountCents: l.amount_cents,
          techPercent: l.tech_percent,
          lineCents: l.line_cents,
          ownerName: l.owner_name,
          openFixRequest: l.open_fix_request?.fixRequest ?? null,
        }),
      ),
  }),
  z.object({ outcome: z.enum(["not_found", "illegal"]) }),
]);

const askAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("asked"), fix_request: fixRequestRow }),
  z.object({ outcome: z.enum(["fix_already_asked", "not_found", "illegal"]) }),
]);

const pageAnswer = z.object({ outcome: z.literal("ok"), fix_requests: z.array(fixRequestRow) });

/** A stored answer is already in the API's shape (keys live 24 hours). */
const storedAnswer = z.object({ fixRequest: fixRequestSchema });

/** Thrown inside the transaction to roll it back, the key claim too. */
class Refused extends Error {
  constructor(readonly outcome: "fix_already_asked" | "not_found" | "illegal") {
    super(outcome);
  }
}

export function createFixRequestsRepo(db: Db): FixRequestsRepo {
  return {
    jobLine: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select ledger.job_line($1, $2) as answer", [
          businessId,
          jobId,
        ]);
        return lineAnswer.parse(row?.answer);
      }),
    ask: async (userId, request): Promise<AskFixOutcome> => {
      try {
        const once = await db.asCaller(userId, (query) =>
          onceOnly(
            query,
            { businessId: request.businessId, key: request.key, requestHash: request.requestHash },
            async () => {
              const [row] = await query<{ answer: unknown }>(
                "select ledger.ask_fix($1, $2, $3, $4) as answer",
                [request.businessId, request.jobId, request.reason, request.note],
              );
              const asked = askAnswer.parse(row?.answer);
              if (asked.outcome !== "asked") throw new Refused(asked.outcome);
              return { fixRequest: asked.fix_request.fixRequest };
            },
          ),
        );
        switch (once.outcome) {
          case "first":
            return { outcome: "asked", fixRequest: once.value.fixRequest };
          case "repeat":
            return { outcome: "repeat", fixRequest: storedAnswer.parse(once.answer).fixRequest };
          case "reused":
            return { outcome: "reused" };
        }
      } catch (error) {
        if (error instanceof Refused) return { outcome: error.outcome };
        throw error;
      }
    },
    page: (userId, request) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select ledger.fix_requests_page($1, $2, $3, $4, $5) as answer",
          [
            request.businessId,
            request.state,
            request.before?.at ?? null,
            request.before?.id ?? null,
            request.rows,
          ],
        );
        return pageAnswer.parse(row?.answer).fix_requests;
      }),
  };
}
