// Postgres side of JobStatusRepo: jobs.move_status (migration 20261214030000).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import { asCallerOrRefused, Refused } from "../../../../platform/idempotency";
import type { JobStatusRepo } from "../../application/ports";
import { jobRow } from "./jobs.repo";

const moveAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("moved"), job: jobRow }),
  z.object({ outcome: z.enum(["illegal", "not_found"]) }),
]);

export function createJobStatusRepo(db: Db): JobStatusRepo {
  return {
    move: async (userId, businessId, jobId, status, point, seenTechId) => {
      const done = await asCallerOrRefused(db, userId, async (query) => {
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
        const answer = moveAnswer.parse(row?.answer);
        // The job row is locked, so this is its tech now. Undone with its event and email (B577).
        const isOther =
          seenTechId !== undefined &&
          answer.outcome === "moved" &&
          answer.job.techId !== seenTechId;
        if (isOther) throw new Refused("job_tech_changed" as const);
        return answer;
      });
      return done.ok ? done.value : { outcome: "job_tech_changed" };
    },
  };
}
