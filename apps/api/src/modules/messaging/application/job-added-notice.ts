// The owner's notice of a job a tech added (B435): 20 seconds after the add, when its undo ends, the
// queue item asks messaging.tell_job_added. The SQL decides and writes; this only runs it and logs.
// Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
import type { Logger } from "../../../platform/logger";
import type { QueueItem } from "../../../platform/queue";
import type { JobAddedRepo } from "./ports";

interface Deps {
  jobsAdded: JobAddedRepo;
  logger: Logger;
}

/**
 * Runs one 'messaging.job_added' item. A database error throws, so the queue retries.
 * Logs ids, the outcome and the count only, never a name or a person's id.
 */
export const tellJobAdded =
  ({ jobsAdded, logger }: Deps) =>
  async (item: QueueItem<{ jobId: string }>) => {
    const { jobId } = item.payload;
    const answer = await jobsAdded.tell(item.businessId, jobId);
    logger
      .child({ queueItemId: item.id, businessId: item.businessId, jobId })
      .info(
        "job added notice",
        answer.outcome === "ok"
          ? { outcome: answer.outcome, count: answer.notifications }
          : { outcome: answer.outcome, reason: answer.reason, count: 0 },
      );
  };
