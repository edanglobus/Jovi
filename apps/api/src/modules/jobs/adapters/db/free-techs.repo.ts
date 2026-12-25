// Postgres side of FreeTechsRepo: jobs.free_techs (newest in migration 20261226020000).
import type { FreeTech, FreeTechs, FreeTechsJob } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime as utc } from "../../../../platform/db";
import type { FreeTechsRepo } from "../../application/ports";

// Only the fields the drawer needs; anything else in the answer is dropped.
const clashRow = z
  .object({ job_id: z.uuid(), start: utc, minutes: z.int().min(1) })
  .transform((c) => ({ jobId: c.job_id, start: c.start, minutes: c.minutes }));

const techRow = z
  .object({
    id: z.uuid(),
    name: z.string(),
    current: z.boolean(),
    overlap_minutes: z.int().min(0),
    free_from: utc.nullable(),
    free_until: utc.nullable(),
    jobs_that_day: z.int().min(0),
    clashes: z.array(clashRow),
    off_until: z.string().nullish(),
  })
  .transform(
    (t): FreeTech => ({
      id: t.id,
      name: t.name,
      current: t.current,
      overlapMinutes: t.overlap_minutes,
      freeFrom: t.free_from,
      freeUntil: t.free_until,
      jobsThatDay: t.jobs_that_day,
      clashes: t.clashes,
      ...(t.off_until && { offUntil: t.off_until }),
    }),
  );

// The drawer's header (B228); extra keys such as a phone are dropped.
const jobRow = z
  .object({
    number: z.int().min(1),
    customer_name: z.string().nullable(),
    quoted_price_cents: z.int().min(0).nullable(),
    offered_to: z.int().min(0),
  })
  .transform(
    (j): FreeTechsJob => ({
      number: j.number,
      customerName: j.customer_name,
      quotedPriceCents: j.quoted_price_cents,
      offeredTo: j.offered_to,
    }),
  );

const freeTechsAnswer = z
  .object({
    job_id: z.uuid(),
    time_zone: z.string(),
    start: utc,
    minutes: z.int().min(1),
    techs: z.array(techRow),
    job: jobRow,
  })
  .transform(
    (a): FreeTechs => ({
      jobId: a.job_id,
      timeZone: a.time_zone,
      start: a.start,
      minutes: a.minutes,
      techs: a.techs,
      job: a.job,
    }),
  );

export function createFreeTechsRepo(db: Db): FreeTechsRepo {
  return {
    read: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select jobs.free_techs($1, $2) as answer", [
          businessId,
          jobId,
        ]);
        return row?.answer == null ? null : freeTechsAnswer.parse(row.answer);
      }),
  };
}
