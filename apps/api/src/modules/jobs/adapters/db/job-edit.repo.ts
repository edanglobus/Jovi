// Postgres side of JobEditRepo: jobs.edit_job (B85, B204 allow_overlap), then jobs.save_place.
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { JobChanges, JobEditRepo } from "../../application/ports";
import { jobRow, savePlace } from "./jobs.repo";

const editAnswer = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("edited"), job: jobRow, tech_notified: z.boolean() })
    .transform((a) => ({ outcome: a.outcome, job: a.job, techNotified: a.tech_notified })),
  z.object({ outcome: z.enum(["illegal", "not_found", "unknown_job_type", "scheduled_in_past"]) }),
  z
    .object({ outcome: z.literal("tech_busy"), busy_job_ids: z.array(z.uuid()) })
    .transform((a) => ({ outcome: a.outcome, busyJobIds: a.busy_job_ids })),
]);

const columns: Record<Exclude<keyof JobChanges, "place">, string> = {
  address: "address",
  jobTypeId: "job_type_id",
  customFields: "custom_fields",
  scheduledAt: "scheduled_at",
  urgent: "urgent",
  quotedPriceCents: "quoted_price_cents",
  taxBasisPoints: "tax_basis_points",
  leadSource: "lead_source",
  notes: "notes",
  durationMinutes: "duration_minutes",
};

/** Only the keys sent, named like the columns, so the database tells "left out" from "clear". */
const changesRow = (changes: JobChanges) =>
  Object.fromEntries(
    Object.entries(changes)
      .filter(([key, value]) => value !== undefined && key !== "place")
      .map(([key, value]) => [columns[key as keyof typeof columns], value]),
  );

export function createJobEditRepo(db: Db): JobEditRepo {
  return {
    edit: (userId, businessId, jobId, changes, allowOverlap) =>
      db.asCaller(userId, async (query) => {
        // Sent as text: a string bound to a jsonb param is read as one JSON string, not an object.
        const [row] = await query<{ answer: unknown }>(
          "select jobs.edit_job($1, $2, $3::text::jsonb, $4) as answer",
          [businessId, jobId, JSON.stringify(changesRow(changes)), allowOverlap],
        );
        const answer = editAnswer.parse(row?.answer);
        // A new address replaces the place, or clears it when none came with it (B62).
        if (answer.outcome === "edited" && changes.address !== undefined) {
          await savePlace(query, businessId, jobId, changes.place ?? null);
        }
        return answer;
      }),
  };
}
