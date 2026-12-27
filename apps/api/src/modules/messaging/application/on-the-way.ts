// "On the way" email (B128, product spec F3/F6, ADR 0020): when a job moves On the way, the
// customer gets one email in the business's name. The move never waits for it: a jobs trigger
// writes JobMovedOnTheWay to the outbox and this listener sends after the commit.
// Spec: agent-os/specs/2026-12-19-0026-on-the-way-email
import { z } from "zod";
import type { EmailCap } from "../../../platform/email-cap";
import { escapeHtml } from "../../../platform/html";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import { TryLater } from "../../../platform/try-later";
import { EmailsPaused } from "./counted-email";
import {
  composeCustomerEmail,
  type LogoUrl,
  notRetriedReason,
  type ReplyAddress,
  type WebAddress,
} from "./customer-email";
import type { CountedEmailPort, CustomerEmailMessage, EmailRepo, OnTheWayFacts } from "./ports";
import { sendKey } from "./send-key";

/** Written by the jobs trigger queue_on_the_way (migration 20261219091000): ids only. */
export interface JobMovedOnTheWay {
  name: "JobMovedOnTheWay";
  businessId: string;
  occurredAt: string;
  payload: { jobId: string; eventId: string };
}

const payloadSchema = z.object({ jobId: z.uuid(), eventId: z.uuid() });

interface Deps {
  emails: EmailRepo;
  email: CountedEmailPort;
  emailCap: EmailCap;
  unsubscribeUrl: (businessId: string, email: string) => string;
  /** B148: the logo link; not set, no logo. */
  logoUrl?: LogoUrl | undefined;
  webAddress: WebAddress;
  replyAddress: ReplyAddress;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/** "<Tech> from <Business> is on the way", or "Your technician ..." when no name is saved. */
export const onTheWayLine = (techName: string | null, businessName: string) =>
  `${techName ?? "Your technician"} from ${businessName} is on the way`;

const heldReason = (error: TryLater) => (error instanceof EmailsPaused ? "paused" : "daily_cap");

/**
 * JobMovedOnTheWay: one email when the job is still On the way and the customer gave an email.
 * Throws on a database error or an unavailable provider, so the outbox retries; the same event
 * twice carries one idempotency key. Each try saves whether the customer was told (B686). Logs ids
 * and reasons only, never the address or the text.
 */
export const sendOnTheWay =
  ({
    emails,
    email,
    emailCap,
    unsubscribeUrl,
    logoUrl,
    webAddress,
    replyAddress,
    logger,
    errorReporter,
  }: Deps) =>
  async (event: { name: string; businessId: string; payload: unknown }) => {
    const { businessId } = event;
    const { jobId, eventId } = payloadSchema.parse(event.payload);
    const log = logger.child({ eventName: event.name, businessId, jobId, eventId });
    const settle = (told: boolean) => emails.settleOnTheWay({ businessId, jobId, eventId, told });

    /** False when the provider will not take it, so another try is no use. */
    const deliver = async (message: CustomerEmailMessage): Promise<boolean> => {
      try {
        await email.send({ businessId, message });
        return true;
      } catch (error) {
        // Emails are paused (B684) or the provider's own quota is used up (B526): the next try
        // is tomorrow, as useless as over our cap.
        if (error instanceof TryLater) {
          log.info("on the way email skipped", { reason: heldReason(error) });
          return false;
        }
        const reason = notRetriedReason(error);
        if (reason === undefined) throw error;
        log.error("on the way email failed", { error, reason });
        errorReporter.capture(error, { eventName: event.name, jobId, eventId, reason });
        return false;
      }
    };

    /** One try; false when no email goes and none will be tried again. */
    const send = async (facts: Extract<OnTheWayFacts, { outcome: "send" }>): Promise<boolean> => {
      const line = onTheWayLine(facts.techName, facts.name);
      const key = sendKey("on-the-way", eventId, facts.to);
      const prepared = composeCustomerEmail(
        facts,
        {
          businessId,
          to: facts.to,
          kind: "on_the_way",
          subject: line,
          text: `${line}.`,
          html: `<p>${escapeHtml(line)}.</p>`,
          replyTo: await replyAddress(businessId),
          idempotencyKey: key,
        },
        { unsubscribeUrl, logoUrl, webAddress },
      );
      if (prepared.outcome === "skipped") {
        log.info("on the way email skipped", { reason: prepared.reason });
        return false;
      }
      // Skipped, not kept for later: tomorrow it is useless (B467).
      if (await emailCap.take({ kind: "on_the_way", businessId, key })) {
        log.info("on the way email skipped", { reason: "daily_cap" });
        return false;
      }
      return deliver(prepared.message);
    };

    const facts = await emails.onTheWayFacts(businessId, jobId, eventId);
    if (facts.outcome === "skipped") {
      log.info("on the way email skipped", { reason: facts.reason });
      // Gone or moved on: nobody is on the way, so there is nothing to tell.
      if (facts.reason === "no_email") await settle(false);
      return;
    }
    let isSent: boolean;
    try {
      isSent = await send(facts);
    } catch (error) {
      // The outbox tries again: the first error counts, not a mark that failed too.
      await settle(false).catch((markError: unknown) =>
        log.warn("on the way mark not saved", { error: markError }),
      );
      throw error;
    }
    // A failing mark throws so the outbox retries; the retry keeps the idempotency key (one email).
    await settle(isSent);
    if (isSent) log.info("on the way email sent");
  };
