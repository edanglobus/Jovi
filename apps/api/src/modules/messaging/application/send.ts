// Senders: turn other modules' events into center rows and pushes (F17).
// Spec: agent-os/specs/2026-12-14-0900-notifications
import type { Logger } from "../../../platform/logger";
import type { NotificationsRepo, PushPort } from "./ports";

interface SendDeps {
  notifications: NotificationsRepo;
  push: PushPort;
  logger: Logger;
}

/**
 * OffersSent: each offered tech gets a job_offer and a push. The database decides who and skips
 * techs notified already, so the same event twice pushes once. Never throws: a failed push must
 * not fail the offer (the center row stays the source of truth).
 */
export const notifyOffers =
  ({ notifications, push, logger }: SendDeps) =>
  async (event: { businessId: string; payload: { jobId: string; sentBy: string } }) => {
    const { jobId, sentBy } = event.payload;
    let saved: Awaited<ReturnType<NotificationsRepo["notifyOffers"]>>;
    try {
      saved = await notifications.notifyOffers(sentBy, event.businessId, jobId);
    } catch (error) {
      logger.error("notify offers failed", { error, businessId: event.businessId, jobId });
      return;
    }
    for (const { userId, notification } of saved) {
      try {
        await push.send({
          userId,
          notificationId: notification.id,
          category: notification.category,
          jobId: notification.jobId,
        });
      } catch (error) {
        logger.error("push failed", { error, notificationId: notification.id });
      }
    }
  };
