// PaidFeatureDayFull listener (B679): one plain text email to each admin (B848; SUPPORT_EMAIL while
// there is none) when a paid feature used up its number for all businesses together. The database
// writes the event once a day per feature.
// Spec: agent-os/specs/2026-12-25-2350-paid-features, b679.md and b848.md
import { PRODUCT_NAME } from "@jovi/shared";
import { z } from "zod";
import type { EmailCap } from "../../../platform/email-cap";
import { notRetriedReason } from "../../../platform/email-failure";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import { featureName } from "../domain/feature-names";
import type { AdminAddress, AdminEmails, EmailPort } from "./ports";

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

const dayFullText = (name: string, limit: number, day: string) =>
  [
    `${name} reached its number for all businesses together: ${limit} on ${day} (UTC).`,
    "It is paused for everyone and starts again by itself at midnight UTC. Jobs still save.",
    "There is no second email about it today, also if the number is raised and reached again.",
    'To raise the number or keep it paused: "Paid features: pause, raise, look" in infra/README.md.',
  ].join("\n");

/** `adminId` not there: SUPPORT_EMAIL. */
interface Receiver {
  to: string;
  adminId?: string;
}

/** Who gets it. An admin with no login email: SUPPORT_EMAIL, once. */
function receivers(admins: AdminAddress[], supportEmail: string | undefined): Receiver[] {
  const own = admins.flatMap(({ id, email }) => (email ? [{ to: email, adminId: id }] : []));
  const support = own.length < admins.length || admins.length === 0;
  return support && supportEmail ? [...own, { to: supportEmail }] : own;
}

/**
 * Throws when the provider is unavailable, so the outbox retries with the same idempotency keys.
 * It does not wait for the daily email limit (B467): "paused today" is no use tomorrow.
 */
export const emailDayFull =
  ({
    admins,
    email,
    emailCap,
    supportEmail,
    logger,
    errorReporter,
  }: {
    admins: AdminEmails;
    email: EmailPort;
    emailCap: Pick<EmailCap, "countNotice">;
    /** SUPPORT_EMAIL. Not set (only with the fake provider): nobody there gets it. */
    supportEmail: string | undefined;
    logger: Logger;
    errorReporter: ErrorReporter;
  }) =>
  async (event: { name: string; payload: unknown }): Promise<void> => {
    const { feature, day, limit } = payloadSchema.parse(event.payload);
    const log = logger.child({ eventName: event.name, feature, day, limit });
    log.warn("paid feature day full");
    const all = receivers(await admins.all(), supportEmail);
    if (all.length === 0) {
      log.info("paid feature email skipped", { reason: "support_email_not_set" });
      return;
    }
    const name = featureName(feature);
    const message = {
      subject: `${PRODUCT_NAME}: ${name} is paused until midnight UTC`,
      text: dayFullText(name, limit, day),
    };
    /** Answers the failure when it is worth a retry, so the others still get theirs. */
    const sendOne = async ({ to, adminId }: Receiver): Promise<{ again?: unknown }> => {
      const key = `paid-feature-full-${feature}-${day}`;
      const idempotencyKey = adminId ? `${key}-${adminId}` : key;
      const sendLog = adminId ? log.child({ adminId }) : log;
      try {
        await email.send({ to, ...message, idempotencyKey });
      } catch (error) {
        const reason = notRetriedReason(error);
        if (reason === undefined) return { again: error };
        sendLog.error("paid feature email failed", { error, reason });
        errorReporter.capture(error, { eventName: event.name, feature, reason });
        return {};
      }
      // After the send, so tries that failed don't use up the spare emails of the day.
      await emailCap.countNotice("paid_feature_full", idempotencyKey);
      sendLog.info("paid feature email sent", { reason: "sent" });
      return {};
    };
    const failed: unknown[] = [];
    // One by one: the provider allows few calls a second.
    for (const one of all) {
      const { again } = await sendOne(one);
      if (again !== undefined) failed.push(again);
    }
    if (failed.length > 0) throw failed[0];
  };
