// Postgres side of OwnJobsRepo: jobs.add_own_job and jobs.undo_own_job (migration 20261223213300, B435).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { OwnJobRow, OwnJobsRepo } from "../../application/ports";
import { jobRow, newJobRefusals, placeJson } from "./jobs.repo";

const addAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.enum(["created", "existing"]), job: jobRow }),
  ...newJobRefusals,
]);
const undoAnswer = z.object({ outcome: z.enum(["undone", "too_late", "not_found"]) });

/** jobs.add_own_job's arguments, in order. Left out: null. */
const addParams = (job: OwnJobRow) => [
  job.id,
  job.businessId,
  job.phone,
  job.customerName ?? null,
  job.customerEmail ?? null,
  job.address,
  job.jobTypeId,
  job.scheduledAt ?? null,
  job.quotedPriceCents ?? null,
  job.notes ?? null,
  JSON.stringify(job.customFields),
  job.allowOpenJob,
  placeJson(job.place),
];

export function createOwnJobsRepo(db: Db): OwnJobsRepo {
  return {
    add: (userId, job) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          `select jobs.add_own_job($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::text::jsonb, $12,
                                   $13::text::jsonb) as answer`,
          addParams(job),
        );
        return addAnswer.parse(row?.answer);
      }),
    undo: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.undo_own_job($1, $2) as answer",
          [businessId, jobId],
        );
        return undoAnswer.parse(row?.answer).outcome;
      }),
  };
}
