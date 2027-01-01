// Senders: turn other modules' events into center rows and pushes (F17).
// Spec: agent-os/specs/2026-12-14-0900-notifications
import { EXPORT_KEEP_DAYS, notificationCategorySchema, PRODUCT_NAME } from "@jovi/shared";
import { z } from "zod";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import { changePushText, jobPushText } from "./job-push-text";
import { offerPushText } from "./offer-push-text";
import type { NotificationsRepo, PushPort, SavedNotification } from "./ports";

interface SendDeps {
  notifications: NotificationsRepo;
  push: PushPort;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/**
 * OffersSent: each offered tech gets a job_offer and a push. The database decides who and skips
 * techs notified already, so the same event twice pushes once. Throws when the center rows were
 * not saved (nothing saved, safe to run again), so the outbox retries (B76). A failed push is
 * reported and not retried: the center row stays the source of truth.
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
    const { notifications: saved, words } = await notifications.notifyOffers(
      sentBy,
      event.businessId,
      jobId,
    );
    await pushAll(push, saved, fail, words && offerPushText(words));
  };

/** NotificationSaved payload, written by the pg_cron sweeps (B93): ids and facts only. */
const notificationSaved = z.object({
  notificationId: z.uuid(),
  userId: z.uuid(),
  jobId: z.uuid().nullable(),
  category: z.string(),
});

/**
 * B173: fixed words for a saved export. No link (a signed url must not pass push vendors), no
 * number or name; the phone opens the export and asks for a short link then.
 */
export const EXPORT_READY_PUSH_TEXT = {
  title: "Your Excel file is ready",
  body: `Open ${PRODUCT_NAME} to download it. It is kept for ${EXPORT_KEEP_DAYS} days.`,
} as const;

/**
 * NotificationSaved: one push for a row the database already saved and marked push. A bad payload
 * throws, so the outbox retries and finally reports it. A failed push is reported and not retried;
 * job facts that can't be read are reported, and the push goes out with its title alone (B886).
 * A kind this API does not know (rolled back past it, B527) has no words here: no push, and no retry.
 */
export const pushSaved =
  ({ notifications, push, logger, errorReporter }: SendDeps) =>
  async (event: { name: string; businessId: string; payload: unknown }) => {
    const { notificationId, userId, jobId, ...saved } = notificationSaved.parse(event.payload);
    const report = (message: string, error: unknown) => {
      logger.error(message, { error, eventName: event.name, notificationId });
      errorReporter.capture(error, { eventName: event.name, notificationId });
    };
    const kind = notificationCategorySchema.safeParse(saved.category);
    if (!kind.success) {
      logger.warn("push of an unknown kind dropped", { notificationId, category: saved.category });
      return;
    }
    const category = kind.data;
    const jobText = async () => {
      if (!jobId) return null;
      try {
        const { job, change } = await notifications.jobFacts(userId, notificationId);
        if (change) return changePushText(change, job);
        return job && jobPushText(job, category);
      } catch (error) {
        report("job facts of a push not read", error);
        return null;
      }
    };
    try {
      const text = category === "export_ready" ? { ...EXPORT_READY_PUSH_TEXT } : await jobText();
      await push.send({
        userId,
        businessId: event.businessId,
        notificationId,
        category,
        jobId,
        text,
      });
    } catch (error) {
      report("push failed", error);
    }
  };

/**
 * One push per saved row the database marked push (quiet hours hold the rest in the center).
 * A failed push is reported (without its text) and the rest still go out.
 */
export async function pushAll(
  push: PushPort,
  saved: SavedNotification[],
  fail: (message: string, error: unknown, fields?: Record<string, unknown>) => void,
  text: { title: string; body: string } | null = null,
) {
  for (const { userId, notification } of saved.filter((row) => row.push)) {
    try {
      await push.send({
        userId,
        businessId: notification.businessId,
        notificationId: notification.id,
        category: notification.category,
        jobId: notification.jobId,
        text,
      });
    } catch (error) {
      fail("push failed", error, { notificationId: notification.id });
    }
  }
}
