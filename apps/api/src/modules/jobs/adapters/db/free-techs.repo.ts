// Postgres side of FreeTechsRepo: jobs.free_techs (migration 20261215020000).
import type { FreeTech, FreeTechs } from "@jovi/shared";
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
    clashes: z.array(clashRow),
  })
  .transform(
    (t): FreeTech => ({
      id: t.id,
      name: t.name,
      current: t.current,
      overlapMinutes: t.overlap_minutes,
      freeFrom: t.free_from,
      freeUntil: t.free_until,
      clashes: t.clashes,
    }),
  );

const freeTechsAnswer = z
  .object({
    job_id: z.uuid(),
    time_zone: z.string(),
    start: utc,
    minutes: z.int().min(1),
    techs: z.array(techRow),
  })
  .transform(
    (a): FreeTechs => ({
      jobId: a.job_id,
      timeZone: a.time_zone,
      start: a.start,
      minutes: a.minutes,
      techs: a.techs,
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
