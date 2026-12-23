// An estimate email the outbox gave up on (B532): the database marks the estimate and tells the owner,
// once. Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed
import type { Logger } from "../../../platform/logger";
import type { QueueItem } from "../../../platform/queue";
import type { EstimateRepo } from "./ports";
import type { EstimateEmailFailedPayload } from "./queue-kinds";

interface Deps {
  estimates: Pick<EstimateRepo, "settleEmail">;
  logger: Logger;
}

/** Safe to repeat. A database error throws, so the queue retries. Logs ids, the outcome and the
 * count of notices only. */
export const settleFailedEstimateEmail =
  ({ estimates, logger }: Deps) =>
  async ({ id: queueItemId, businessId, payload }: QueueItem<EstimateEmailFailedPayload>) => {
    const { estimateId, emailId } = payload;
    const answer = await estimates.settleEmail({ businessId, estimateId, emailId, failed: true });
    logger
      .child({ queueItemId, businessId, estimateId, emailId })
      .info("failed estimate email settled", {
        outcome: answer.outcome,
        count: answer.outcome === "failed" ? answer.notifications : 0,
      });
  };
