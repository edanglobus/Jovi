// B185: close and correct answers stored before jobs carried `number`.
// Spec: agent-os/specs/2026-12-15-1630-job-number-everywhere ("Stored answers")
import { z } from "zod";
import type { Query } from "../../../../platform/db";
import type { Logger } from "../../../../platform/logger";

const storedJob = z.object({ job: z.looseObject({ number: z.unknown().optional() }) }).loose();

/**
 * A stored answer with no `number` gets it from the job (the number never changes, so it is the
 * answer a fresh call gives). Runs in the replay's transaction. Keys live 24 hours.
 */
export async function withJobNumber(
  query: Query,
  logger: Pick<Logger, "warn">,
  businessId: string,
  key: string,
  answer: unknown,
): Promise<unknown> {
  const stored = storedJob.safeParse(answer);
  if (!stored.success || stored.data.job.number !== undefined) return answer;
  const [row] = await query<{ number: number | null }>(
    "select jobs.stored_job_number($1, $2) as number",
    [businessId, key],
  );
  if (row?.number == null) {
    // The answer check fails next; this says why. No key or answer: they can hold personal data.
    logger.warn("stored answer has no job number", { businessId });
    return answer;
  }
  return { ...stored.data, job: { ...stored.data.job, number: row.number } };
}
