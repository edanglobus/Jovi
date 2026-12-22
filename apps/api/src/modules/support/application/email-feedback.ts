// FeedbackSent listener (B327): one plain text email to SUPPORT_EMAIL through the email port.
// The send never waits for it: the outbox delivers after the commit and retries.
// Spec: agent-os/specs/2026-12-22-0500-feedback
import { z } from "zod";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import type { EmailPort, FeedbackFacts, FeedbackRepo } from "./ports";

/** Written by support.send_feedback (migration 20261222131000): the id only. */
export interface FeedbackSent {
  name: "FeedbackSent";
  businessId: string;
  occurredAt: string;
  payload: { feedbackId: string };
}

const payloadSchema = z.object({ feedbackId: z.uuid() });

/**
 * The provider's answer when a retry can't fix it, else undefined (the listener rethrows so the
 * outbox retries). Same rule as messaging's notRetriedReason; checked by shape.
 */
const notRetriedReason = (error: unknown): string | undefined => {
  const reason = (error as { reason?: unknown } | null)?.reason;
  return reason === "rejected" || reason === "not_allowed" ? reason : undefined;
};

/** Text only: the feedback is the person's raw words, so nothing they type becomes markup. */
export const feedbackEmailText = (facts: FeedbackFacts) =>
  [
    `Business: ${facts.businessName} (${facts.businessId})`,
    `Sender: ${facts.senderName ?? "(no longer in the business)"} (${facts.senderId})`,
    `Screen: ${facts.screen}`,
    `App version: ${facts.appVersion}`,
    `Device: ${facts.device}`,
    `Sent at: ${facts.createdAt}`,
    `Feedback id: ${facts.feedbackId}`,
    "",
    facts.text,
  ].join("\n");

/**
 * Throws on a database error or an unavailable provider, so the outbox retries with the same
 * idempotency key. Logs ids and reasons only: never the text, names or the support address.
 */
export const emailFeedback =
  ({
    feedback,
    email,
    supportEmail,
    logger,
    errorReporter,
  }: {
    feedback: FeedbackRepo;
    email: EmailPort;
    /** SUPPORT_EMAIL. Not set (only with the fake provider): the email is skipped. */
    supportEmail: string | undefined;
    logger: Logger;
    errorReporter: ErrorReporter;
  }) =>
  async (event: { name: string; businessId: string; payload: unknown }) => {
    const { feedbackId } = payloadSchema.parse(event.payload);
    const log = logger.child({ eventName: event.name, businessId: event.businessId, feedbackId });
    if (!supportEmail) {
      log.info("feedback email skipped", { reason: "support_email_not_set" });
      return;
    }
    const facts = await feedback.emailFacts(feedbackId);
    if (!facts) {
      log.info("feedback email skipped", { reason: "not_found" });
      return;
    }
    try {
      await email.send({
        to: supportEmail,
        subject: `Jovi feedback: ${facts.businessName}`,
        text: feedbackEmailText(facts),
        idempotencyKey: `feedback-${feedbackId}`,
      });
    } catch (error) {
      const reason = notRetriedReason(error);
      if (reason === undefined) throw error;
      log.error("feedback email failed", { error, reason });
      errorReporter.capture(error, { eventName: event.name, feedbackId, reason });
      return;
    }
    log.info("feedback email sent", { reason: "sent" });
  };
