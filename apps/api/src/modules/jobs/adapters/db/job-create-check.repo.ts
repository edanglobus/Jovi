// Postgres side of the live job.create check: jobs.check_job_create (migration 20261215040000).
import type { Db } from "../../../../platform/db";
import type { JobCreateCheck } from "../../application/ports";

export function createJobCreateCheck(db: Db): JobCreateCheck {
  return {
    check: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        await query("select jobs.check_job_create($1)", [businessId]);
      }),
  };
}
