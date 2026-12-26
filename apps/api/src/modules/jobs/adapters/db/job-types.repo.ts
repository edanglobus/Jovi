// Postgres side of job types: jobs.load_trade_pack (migration 20261223222000),
// jobs.list_job_types (20261214120000), add, edit and archive (20261215214000, B112), and the
// tech percent per job type (20261220190000, B298). Questions of a
// type an owner makes or edits: 20261227210000, B751.
import {
  fieldDefinitionSchema,
  type JobType,
  type JobTypePercent,
  jobTypeSchema,
  type TradePack,
} from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import { onceOnly, Refused } from "../../../../platform/idempotency";
import type {
  AddJobTypeOutcome,
  JobTypePercents,
  JobTypesReader,
  JobTypesWriter,
  SetJobTypePercentOutcome,
} from "../../application/ports";

const jobTypeRow = z
  .object({
    id: z.string(),
    key: z.string(),
    name: z.string(),
    icon: z.string(),
    duration_minutes: z.int(),
    price_min_cents: z.int().nullable(),
    price_max_cents: z.int().nullable(),
    fields: z.array(fieldDefinitionSchema),
  })
  .transform(
    (t): JobType => ({
      id: t.id,
      key: t.key,
      name: t.name,
      icon: t.icon,
      durationMinutes: t.duration_minutes,
      priceMinCents: t.price_min_cents,
      priceMaxCents: t.price_max_cents,
      fields: t.fields,
    }),
  );

const addAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("added"), job_type: jobTypeRow }),
  z.object({ outcome: z.enum(["name_taken", "full"]) }),
]);

const editAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("edited"), job_type: jobTypeRow }),
  z.object({ outcome: z.enum(["not_found", "name_taken", "price_range_invalid"]) }),
]);

const archiveAnswer = z.discriminatedUnion("outcome", [
  // Postgres writes +00:00; the contract sends ISO with Z.
  z.object({
    outcome: z.literal("archived"),
    archived_at: z.string().transform((at) => new Date(at).toISOString()),
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

const percentRow = z
  .object({ job_type_id: z.uuid(), name: z.string(), tech_percent: z.int().nullable() })
  .transform(
    (p): JobTypePercent => ({
      jobTypeId: p.job_type_id,
      name: p.name,
      techPercent: p.tech_percent,
    }),
  );

const setPercentAnswer = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("changed"),
      job_type_id: z.uuid(),
      name: z.string(),
      tech_percent: z.int().nullable(),
    })
    .transform(
      (p): SetJobTypePercentOutcome => ({ outcome: "changed", percent: percentRow.parse(p) }),
    ),
  z.object({ outcome: z.enum(["not_found", "invalid_percent"]) }),
]);

/** The first answer, saved with the Idempotency-Key. */
const storedAdd = z.object({ jobType: jobTypeSchema });

export interface JobTypesRepo extends JobTypesReader, JobTypesWriter, JobTypePercents {
  /**
   * Adds the pack's job types the business lacks, none when another pack came first (B471);
   * answers all its live job types.
   */
  loadTradePack(userId: string, businessId: string, pack: TradePack): Promise<JobType[]>;
}

export function createJobTypesRepo(db: Db): JobTypesRepo {
  return {
    loadTradePack: (userId, businessId, pack) =>
      db.asCaller(userId, async (query) => {
        const types = pack.jobTypes.map((type) => ({
          key: type.key,
          name: type.name,
          icon: type.icon,
          duration_minutes: type.durationMinutes,
          price_min_cents: type.priceMinCents,
          price_max_cents: type.priceMaxCents,
          fields: type.fields,
        }));
        // Sent as text: a string bound to a jsonb param is read as one JSON string, not an array.
        const [row] = await query<{ answer: unknown }>(
          "select jobs.load_trade_pack($1, $2, $3::text::jsonb) as answer",
          [businessId, pack.key, JSON.stringify(types)],
        );
        return z.array(jobTypeRow).parse(row?.answer);
      }),
    add: async (userId, jobType, once): Promise<AddJobTypeOutcome> => {
      try {
        const done = await db.asCaller(userId, (query) =>
          onceOnly(query, { businessId: jobType.businessId, ...once }, async () => {
            const [row] = await query<{ answer: unknown }>(
              "select jobs.add_job_type($1, $2, $3, $4, $5, $6, $7::text::jsonb) as answer",
              [
                jobType.businessId,
                jobType.name.trim(),
                jobType.icon,
                jobType.durationMinutes,
                jobType.priceMinCents,
                jobType.priceMaxCents,
                JSON.stringify(jobType.fields),
              ],
            );
            const answer = addAnswer.parse(row?.answer);
            if (answer.outcome !== "added") throw new Refused(answer.outcome);
            return { jobType: answer.job_type };
          }),
        );
        if (done.outcome === "first") return { outcome: "added", jobType: done.value.jobType };
        if (done.outcome === "repeat") {
          return { outcome: "added", jobType: storedAdd.parse(done.answer).jobType };
        }
        return { outcome: "reused" };
      } catch (error) {
        if (error instanceof Refused) return { outcome: error.code } as AddJobTypeOutcome;
        throw error;
      }
    },
    edit: (userId, businessId, jobTypeId, changes) =>
      db.asCaller(userId, async (query) => {
        // Only the keys sent, so a price left out stays and a null one clears.
        const sent = {
          ...(changes.name !== undefined && { name: changes.name.trim() }),
          ...(changes.priceMinCents !== undefined && { price_min_cents: changes.priceMinCents }),
          ...(changes.priceMaxCents !== undefined && { price_max_cents: changes.priceMaxCents }),
          ...(changes.fields !== undefined && { fields: changes.fields }),
        };
        const [row] = await query<{ answer: unknown }>(
          "select jobs.edit_job_type($1, $2, $3::text::jsonb) as answer",
          [businessId, jobTypeId, JSON.stringify(sent)],
        );
        const answer = editAnswer.parse(row?.answer);
        return answer.outcome === "edited"
          ? { outcome: "edited", jobType: answer.job_type }
          : { outcome: answer.outcome };
      }),
    archive: (userId, businessId, jobTypeId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.archive_job_type($1, $2) as answer",
          [businessId, jobTypeId],
        );
        const answer = archiveAnswer.parse(row?.answer);
        return answer.outcome === "archived"
          ? { outcome: "archived", archivedAt: answer.archived_at }
          : { outcome: "not_found" };
      }),
    list: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select jobs.list_job_types($1) as answer", [
          businessId,
        ]);
        return z.array(jobTypeRow).parse(row?.answer);
      }),
    percents: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.job_type_percents($1) as answer",
          [businessId],
        );
        return z.array(percentRow).parse(row?.answer);
      }),
    setPercent: (userId, businessId, jobTypeId, percent) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.set_job_type_percent($1, $2, $3::smallint) as answer",
          [businessId, jobTypeId, percent],
        );
        return setPercentAnswer.parse(row?.answer);
      }),
  };
}
