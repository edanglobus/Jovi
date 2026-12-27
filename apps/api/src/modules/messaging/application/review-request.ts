// Review request email (B127, product spec F6, ADR 0020 points 1 and 4): 2 to 24 hours after a
// done close, the customer gets one email in the business's name with the direct Google "write a
// review" link. The close plans a 'messaging.review_request' queue item 2 hours later (B201) and
// this handler sends. No email, an unsubscribed address, no Place ID or no postal address:
// nothing is sent.
// Specs: agent-os/specs/2026-12-19-0215-review-request-email,
// agent-os/specs/2026-12-19-0430-scheduled-sends-queue, 2026-12-26-0810-receipt-email-waits

import type { EmailCap } from "../../../platform/email-cap";
import { escapeHtml } from "../../../platform/html";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import type { QueueItem } from "../../../platform/queue";
import {
  composeCustomerEmail,
  type LogoUrl,
  notRetriedReason,
  type ReplyAddress,
  type WebAddress,
} from "./customer-email";
import { saveWait } from "./email-wait";
import type { CountedEmailPort, ReviewRequestRepo } from "./ports";
import { sendKey } from "./send-key";

interface Deps {
  reviewRequests: ReviewRequestRepo;
  email: CountedEmailPort;
  emailCap: EmailCap;
  /** Stable link: a retried send carries the same key, so it must carry the same body. */
  unsubscribeUrl: (businessId: string, email: string) => string;
  /** B148: the logo link; not set, no logo. */
  logoUrl?: LogoUrl | undefined;
  webAddress: WebAddress;
  replyAddress: ReplyAddress;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/** Google's direct "write a review" link for a Place ID. */
export const reviewLink = (placeId: string) =>
  `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;

/**
 * Runs one 'messaging.review_request' item: one review request email. Throws on a database error
 * or an unavailable provider, so the queue retries; the same item twice carries one idempotency
 * key and the same body. Over the daily cap (B467) it waits for the next day, saved for the job's page
 * (B692). Logs ids and reasons only, never the address, a name, the Place ID or the text.
 */
export const sendReviewRequest =
  ({
    reviewRequests,
    email,
    emailCap,
    unsubscribeUrl,
    logoUrl,
    webAddress,
    replyAddress,
    logger,
    errorReporter,
  }: Deps) =>
  async (item: QueueItem<{ jobId: string }>) => {
    const { businessId } = item;
    const { jobId } = item.payload;
    const log = logger.child({ queueItemId: item.id, businessId, jobId });
    const facts = await reviewRequests.facts(businessId, jobId);
    if (facts.outcome === "skipped") {
      log.info("review request email skipped", { reason: facts.reason });
      return;
    }
    const thanks = `Thanks again for choosing ${facts.name}.`;
    const ask = "If you have a minute, a Google review helps us a lot.";
    const link = reviewLink(facts.placeId);
    const key = sendKey("review-request", jobId, facts.to);
    const prepared = composeCustomerEmail(
      facts,
      {
        businessId,
        to: facts.to,
        kind: "review_request",
        subject: `How did ${facts.name} do?`,
        text: [thanks, ask, `Leave a review: ${link}`].join("\n\n"),
        html: `<p>${escapeHtml(thanks)}</p><p>${escapeHtml(ask)}</p><p><a href="${escapeHtml(link)}">Leave a review</a></p>`,
        replyTo: await replyAddress(businessId),
        idempotencyKey: key,
      },
      { unsubscribeUrl, logoUrl, webAddress },
    );
    if (prepared.outcome === "skipped") {
      log.info("review request email skipped", { reason: prepared.reason });
      return;
    }
    try {
      await emailCap.takeOrWait({ kind: "review_request", businessId, key });
      await email.send({ businessId, message: prepared.message });
    } catch (error) {
      const hold = (until: Date) => reviewRequests.hold(businessId, jobId, until);
      await saveWait(error, { hold, log, what: "review request email" });
      const reason = notRetriedReason(error);
      if (reason === undefined) throw error;
      log.error("review request email failed", { error, reason });
      errorReporter.capture(error, { kind: item.kind, jobId, reason });
      return;
    }
    log.info("review request email sent", { reason: "sent" });
  };
