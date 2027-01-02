// Postgres side of a job's source (B1050, migration 20270107003000).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobSourceRepo } from "../../application/ports";

const answer = z.enum(["saved", "not_found"]);

export function createJobSourceRepo(db: Db): JobSourceRepo {
  return {
    set: (userId, { businessId, jobId, leadSource }) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.set_lead_source($1, $2, $3) as answer",
          [businessId, jobId, leadSource],
        );
        return answer.parse(row?.answer) === "saved";
      }),
  };
}
