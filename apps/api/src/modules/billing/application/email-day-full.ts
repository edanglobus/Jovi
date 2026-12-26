// PaidFeatureDayFull listener (B679): one plain text email to SUPPORT_EMAIL when a paid feature
// used up its number for all businesses together. The database writes the event once a day per
// feature. Spec: agent-os/specs/2026-12-25-2350-paid-features/b679.md
import { type PaidFeature, PRODUCT_NAME } from "@jovi/shared";
import { z } from "zod";
import type { EmailCap } from "../../../platform/email-cap";
import { notRetriedReason } from "../../../platform/email-failure";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import type { EmailPort } from "./ports";

/** Written by billing.take_at (migration 20261227150000). */
export interface PaidFeatureDayFull {
  name: "PaidFeatureDayFull";
  /** Only the one refused first, by chance: never log or name it. */
  businessId: string;
  occurredAt: string;
  payload: { feature: string; day: string; limit: number };
}

const payloadSchema = z.object({
  // As in billing.features. The key goes into the subject, so no other characters.
  feature: z.string().regex(/^[a-z][a-z_]{0,39}$/),
  day: z.iso.date(),
  limit: z.int().positive(),
});

/** Only the features that stop have a number a day. Another one is named by its key. */
const names: Partial<Record<string, string>> = {
  address_search: "Address search",
  texts: "Texting",
} satisfies Partial<Record<PaidFeature, string>>;

const dayFullText = (name: string, limit: number, day: string) =>
  [
    `${name} reached its number for all businesses together: ${limit} on ${day} (UTC).`,
    "It is paused for everyone and starts again by itself at midnight UTC. Jobs still save.",
    "There is no second email about it today, also if the number is raised and reached again.",
    'To raise the number or keep it paused: "Paid features: pause, raise, look" in infra/README.md.',
  ].join("\n");

/**
 * Throws when the provider is unavailable, so the outbox retries with the same idempotency key.
 * It does not wait for the daily email limit (B467): "paused today" is no use tomorrow.
 */
export const emailDayFull =
  ({
    email,
    emailCap,
    supportEmail,
    logger,
    errorReporter,
  }: {
    email: EmailPort;
    emailCap: Pick<EmailCap, "countNotice">;
    /** SUPPORT_EMAIL. Not set (only with the fake provider): the email is skipped. */
    supportEmail: string | undefined;
    logger: Logger;
    errorReporter: ErrorReporter;
  }) =>
  async (event: { name: string; payload: unknown }): Promise<void> => {
    const { feature, day, limit } = payloadSchema.parse(event.payload);
    const log = logger.child({ eventName: event.name, feature, day, limit });
    log.warn("paid feature day full");
    if (!supportEmail) {
      log.info("paid feature email skipped", { reason: "support_email_not_set" });
      return;
    }
    const name = names[feature] ?? feature;
    try {
      await email.send({
        to: supportEmail,
        subject: `${PRODUCT_NAME}: ${name} is paused until midnight UTC`,
        text: dayFullText(name, limit, day),
        idempotencyKey: `paid-feature-full-${feature}-${day}`,
      });
    } catch (error) {
      const reason = notRetriedReason(error);
      if (reason === undefined) throw error;
      log.error("paid feature email failed", { error, reason });
      errorReporter.capture(error, { eventName: event.name, feature, reason });
      return;
    }
    // After the send, so tries that failed don't use up the spare emails of the day.
    await emailCap.countNotice("paid_feature_full");
    log.info("paid feature email sent", { reason: "sent" });
  };
