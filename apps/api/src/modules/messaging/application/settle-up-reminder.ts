// Settle-up day reminder (B809, F17): at 17:00 business time the queue item asks
// messaging.settle_up_reminder, which writes the center rows; this handler pushes each person's words.
// The words never go through the outbox (ids only, api/events.md).
// Spec: agent-os/specs/2026-12-26-2340-settle-up-day-reminder
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import type { QueueItem } from "../../../platform/queue";
import type { PushPort, SettleUpReminderRepo } from "./ports";
import { pushAll } from "./send";
import { settleUpReminderText } from "./settle-up-reminder-text";

interface Deps {
  reminders: SettleUpReminderRepo;
  push: PushPort;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/**
 * Runs one 'messaging.settle_up_reminder' item. A database error throws, so the queue retries. A failed
 * push is logged and reported, not retried: the center row stays. Logs never hold an amount, a name or
 * a person's id.
 */
export const settleUpReminder =
  ({ reminders, push, logger, errorReporter }: Deps) =>
  async (item: QueueItem<{ day: string }>) => {
    const { businessId } = item;
    const { day } = item.payload;
    const log = logger.child({ queueItemId: item.id, businessId, day });
    const answer = await reminders.send(businessId, day);
    if (answer.outcome === "skipped") {
      const { outcome, reason } = answer;
      log.info("settle-up reminder skipped", { outcome, reason, count: 0 });
      return;
    }
    const { outcome, businessName, balances, notifications } = answer;
    const fail = (message: string, error: unknown, fields = {}) => {
      log.error(message, { error, ...fields });
      errorReporter.capture(error, { queueItemId: item.id, businessId, day, ...fields });
    };
    for (const row of notifications) {
      await pushAll(push, [row], fail, settleUpReminderText(businessName, balances, row.userId));
    }
    log.info("settle-up reminder sent", { outcome, count: notifications.length });
  };
