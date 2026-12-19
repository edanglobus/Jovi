// Review request email (B127, product spec F6, ADR 0020 points 1 and 4): 2 to 24 hours after a
// done close, the customer gets one email in the business's name with the direct Google "write a
// review" link. A pg_cron sweep writes ReviewRequestDue to the outbox and this listener sends.
// No email, an unsubscribed address, no Place ID or no postal address: nothing is sent.
// Spec: agent-os/specs/2026-12-19-0215-review-request-email
import { z } from "zod";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import { composeCustomerEmail, notRetriedReason } from "./customer-email";
import { escapeHtml } from "./html";
import type { EmailPort, ReviewRequestRepo } from "./ports";

/** Written by the pg_cron sweep messaging.sweep_review_requests (migration 20261219101000). */
export interface ReviewRequestDue {
  name: "ReviewRequestDue";
  businessId: string;
  occurredAt: string;
  payload: { jobId: string };
}

const payloadSchema = z.object({ jobId: z.uuid() });

interface Deps {
  reviewRequests: ReviewRequestRepo;
  email: EmailPort;
  /** Stable link: a retried send carries the same key, so it must carry the same body. */
  unsubscribeUrl: (businessId: string, email: string) => string;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/** Google's direct "write a review" link for a Place ID. */
export const reviewLink = (placeId: string) =>
  `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;

/**
 * ReviewRequestDue: one review request email. Throws on a database error or an unavailable
 * provider, so the outbox retries; the same event twice carries one idempotency key and the same
 * body. Logs ids and reasons only, never the address, a name, the Place ID or the text.
 */
export const sendReviewRequest =
  ({ reviewRequests, email, unsubscribeUrl, logger, errorReporter }: Deps) =>
  async (event: { name: string; businessId: string; payload: unknown }) => {
    const { jobId } = payloadSchema.parse(event.payload);
    const log = logger.child({ eventName: event.name, businessId: event.businessId, jobId });
    const facts = await reviewRequests.facts(event.businessId, jobId);
    if (facts.outcome === "skipped") {
      log.info("review request email skipped", { reason: facts.reason });
      return;
    }
    const thanks = `Thanks again for choosing ${facts.name}.`;
    const ask = "If you have a minute, a Google review helps us a lot.";
    const link = reviewLink(facts.placeId);
    const prepared = composeCustomerEmail(
      facts,
      {
        businessId: event.businessId,
        to: facts.to,
        kind: "review_request",
        subject: `How did ${facts.name} do?`,
        text: [thanks, ask, `Leave a review: ${link}`].join("\n\n"),
        html: `<p>${escapeHtml(thanks)}</p><p>${escapeHtml(ask)}</p><p><a href="${escapeHtml(link)}">Leave a review</a></p>`,
        idempotencyKey: `review-request-${jobId}`,
      },
      unsubscribeUrl,
    );
    if (prepared.outcome === "skipped") {
      log.info("review request email skipped", { reason: prepared.reason });
      return;
    }
    try {
      await email.send(prepared.message);
    } catch (error) {
      const reason = notRetriedReason(error);
      if (reason === undefined) throw error;
      log.error("review request email failed", { error, reason });
      errorReporter.capture(error, { eventName: event.name, jobId, reason });
      return;
    }
    log.info("review request email sent", { reason: "sent" });
  };
