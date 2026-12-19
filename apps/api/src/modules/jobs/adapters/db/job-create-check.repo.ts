// Postgres side of the checks before a paid place lookup: jobs.check_job_create (migration
// 20261215040000) and jobs.job_id_state (migration 20261219150000, B226).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobCreateCheck, JobIdCheck } from "../../application/ports";

export function createJobCreateCheck(db: Db): JobCreateCheck {
  return {
    check: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        await query("select jobs.check_job_create($1)", [businessId]);
      }),
  };
}

const idState = z.enum(["free", "here", "taken"]);

export function createJobIdCheck(db: Db): JobIdCheck {
  return {
    state: (userId, businessId, jobId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ state: unknown }>("select jobs.job_id_state($1, $2) as state", [
          businessId,
          jobId,
        ]);
        return idState.parse(row?.state);
      }),
  };
}
