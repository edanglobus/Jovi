// Stuck job alert (B201, F3, F17): 60 minutes after a job went on the way, its queue item asks
// messaging.alert_stuck_job, which tells each person who assigns jobs once, if the job is still
// on the way. The SQL decides and writes; this handler only runs it and logs.
// Spec: agent-os/specs/2026-12-19-0430-scheduled-sends-queue
import type { Logger } from "../../../platform/logger";
import type { QueueItem } from "../../../platform/queue";
import type { StuckJobRepo } from "./ports";

interface Deps {
  stuckJobs: StuckJobRepo;
  logger: Logger;
}

/**
 * Runs one 'messaging.stuck_job_alert' item. A database error throws, so the queue retries.
 * Logs ids, the outcome and the count only, never a name or a person's id.
 */
export const alertStuckJob =
  ({ stuckJobs, logger }: Deps) =>
  async (item: QueueItem<{ jobId: string }>) => {
    const { jobId } = item.payload;
    const answer = await stuckJobs.alert(item.businessId, jobId);
    const log = logger.child({ queueItemId: item.id, businessId: item.businessId, jobId });
    if (answer.outcome === "skipped") {
      log.info("stuck job alert skipped", {
        outcome: answer.outcome,
        reason: answer.reason,
        count: 0,
      });
      return;
    }
    log.info("stuck job alert sent", { outcome: answer.outcome, count: answer.notifications });
  };
