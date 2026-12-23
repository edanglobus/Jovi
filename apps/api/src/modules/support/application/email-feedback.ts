// FeedbackSent listener (B327): one plain text email to SUPPORT_EMAIL through the email port.
// The send never waits for it: the outbox delivers after the commit and retries.
// Spec: agent-os/specs/2026-12-22-0500-feedback
import { PRODUCT_NAME } from "@jovi/shared";
import { z } from "zod";
import type { EmailCap } from "../../../platform/email-cap";
import { notRetriedReason } from "../../../platform/email-failure";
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

/** The subject is a header: CR or LF would start a new header line, so control runs become one space. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: the rule is about control characters
const oneLine = (value: string) => value.replace(/[\u0000-\u001F\u007F-\u009F]+/g, " ").trim();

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
 * idempotency key. Over the daily cap (B467) it waits for the next day. Logs ids and reasons only: never the text, names or the support address.
 */
export const emailFeedback =
  ({
    feedback,
    email,
    emailCap,
    supportEmail,
    logger,
    errorReporter,
  }: {
    feedback: FeedbackRepo;
    email: EmailPort;
    emailCap: EmailCap;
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
    const key = `feedback-${feedbackId}`;
    await emailCap.takeOrWait({ kind: "feedback", businessId: event.businessId, key });
    try {
      await email.send({
        to: supportEmail,
        subject: `${PRODUCT_NAME} feedback: ${oneLine(facts.businessName)}`,
        text: feedbackEmailText(facts),
        idempotencyKey: key,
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
