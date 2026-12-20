// Evening summary (B294, F17): at 19:00 business time the queue item asks
// messaging.evening_summary, which marks the day and writes the owners' center rows; this
// handler pushes the words. The words never go through the outbox (ids only, api/events.md).
// Spec: agent-os/specs/2026-12-20-1800-evening-summary
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import type { QueueItem } from "../../../platform/queue";
import { eveningSummaryText } from "./evening-summary-text";
import type { EveningSummaryRepo, PushPort } from "./ports";
import { pushAll } from "./send";

interface Deps {
  summaries: EveningSummaryRepo;
  push: PushPort;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/**
 * Runs one 'messaging.evening_summary' item. A database error throws, so the queue retries. A
 * failed push is logged and reported without its words and not retried: the center row stays.
 * Logs ids, the day, the outcome and the count only, never an amount, a name or a person's id.
 */
export const eveningSummary =
  ({ summaries, push, logger, errorReporter }: Deps) =>
  async (item: QueueItem<{ day: string }>) => {
    const { day } = item.payload;
    const log = logger.child({ queueItemId: item.id, businessId: item.businessId, day });
    const answer = await summaries.send(item.businessId, day);
    if (answer.outcome === "skipped") {
      log.info("evening summary skipped", {
        outcome: answer.outcome,
        reason: answer.reason,
        count: 0,
      });
      return;
    }
    const fail = (message: string, error: unknown, fields = {}) => {
      log.error(message, { error, ...fields });
      errorReporter.capture(error, {
        queueItemId: item.id,
        businessId: item.businessId,
        day,
        ...fields,
      });
    };
    await pushAll(
      push,
      answer.notifications,
      fail,
      eveningSummaryText(answer.businessName, answer.summary),
    );
    log.info("evening summary sent", {
      outcome: answer.outcome,
      count: answer.notifications.length,
    });
  };
