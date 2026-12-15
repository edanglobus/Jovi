// Senders: turn other modules' events into center rows and pushes (F17).
// Spec: agent-os/specs/2026-12-14-0900-notifications
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import type { NotificationsRepo, PushPort, SavedNotification } from "./ports";

interface SendDeps {
  notifications: NotificationsRepo;
  push: PushPort;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/**
 * OffersSent: each offered tech gets a job_offer and a push. The database decides who and skips
 * techs notified already, so the same event twice pushes once. Never throws: a failed push must
 * not fail the offer (the center row stays the source of truth).
 */
export const notifyOffers =
  ({ notifications, push, logger, errorReporter }: SendDeps) =>
  async (event: {
    name: string;
    businessId: string;
    payload: { jobId: string; sentBy: string };
  }) => {
    const { jobId, sentBy } = event.payload;
    const log = logger.child({ eventName: event.name, businessId: event.businessId, jobId });
    const fail = (message: string, error: unknown, fields = {}) => {
      log.error(message, { error, ...fields });
      errorReporter.capture(error, { eventName: event.name, jobId, ...fields });
    };
    let saved: Awaited<ReturnType<NotificationsRepo["notifyOffers"]>>;
    try {
      saved = await notifications.notifyOffers(sentBy, event.businessId, jobId);
    } catch (error) {
      fail("notify offers failed", error);
      return;
    }
    await pushAll(push, saved, fail);
  };

/**
 * One push per saved row the database marked push (quiet hours hold the rest in the center).
 * A failed push is reported and the rest still go out.
 */
export async function pushAll(
  push: PushPort,
  saved: SavedNotification[],
  fail: (message: string, error: unknown, fields?: Record<string, unknown>) => void,
) {
  for (const { userId, notification } of saved.filter((row) => row.push)) {
    try {
      await push.send({
        userId,
        notificationId: notification.id,
        category: notification.category,
        jobId: notification.jobId,
      });
    } catch (error) {
      fail("push failed", error, { notificationId: notification.id });
    }
  }
}
