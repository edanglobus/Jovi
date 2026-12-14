// Postgres side of JobStatusRepo: jobs.move_status (migration 20261214030000).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobStatusRepo } from "../../application/ports";
import { jobRow } from "./jobs.repo";

const moveAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("moved"), job: jobRow }),
  z.object({ outcome: z.enum(["illegal", "not_yours", "not_found"]) }),
]);

export function createJobStatusRepo(db: Db): JobStatusRepo {
  return {
    move: (userId, businessId, jobId, status, point) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.move_status($1, $2, $3, $4, $5, $6) as answer",
          [
            businessId,
            jobId,
            status,
            point?.lat ?? null,
            point?.lng ?? null,
            point?.accuracyMeters ?? null,
          ],
        );
        return moveAnswer.parse(row?.answer);
      }),
  };
}
