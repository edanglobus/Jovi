// "On the way" email (B128, product spec F3/F6, ADR 0020): when a job moves On the way, the
// customer gets one email in the business's name. The move never waits for it: a jobs trigger
// writes JobMovedOnTheWay to the outbox and this listener sends after the commit.
// Spec: agent-os/specs/2026-12-19-0026-on-the-way-email
import { z } from "zod";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import { composeCustomerEmail } from "./customer-email";
import { escapeHtml } from "./html";
import type { EmailPort, EmailRepo } from "./ports";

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
  email: EmailPort;
  unsubscribeUrl: (businessId: string, email: string) => string;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/** "<Tech> from <Business> is on the way", or "Your technician ..." when no name is saved. */
export const onTheWayLine = (techName: string | null, businessName: string) =>
  `${techName ?? "Your technician"} from ${businessName} is on the way`;

/** Provider answers that a retry can't fix (EmailSendFailed reasons; checked by shape). */
const notRetried = new Set(["rejected", "not_allowed"]);

/**
 * JobMovedOnTheWay: one email when the job is still On the way and the customer gave an email.
 * Throws on a database error or an unavailable provider, so the outbox retries; the same event
 * twice carries one idempotency key. Logs ids and reasons only, never the address or the text.
 */
export const sendOnTheWay =
  ({ emails, email, unsubscribeUrl, logger, errorReporter }: Deps) =>
  async (event: { name: string; businessId: string; payload: unknown }) => {
    const { jobId, eventId } = payloadSchema.parse(event.payload);
    const log = logger.child({
      eventName: event.name,
      businessId: event.businessId,
      jobId,
      eventId,
    });
    const facts = await emails.onTheWayFacts(event.businessId, jobId, eventId);
    if (facts.outcome === "skipped") {
      log.info("on the way email skipped", { reason: facts.reason });
      return;
    }
    const line = onTheWayLine(facts.techName, facts.name);
    const prepared = composeCustomerEmail(
      facts,
      {
        businessId: event.businessId,
        to: facts.to,
        kind: "on_the_way",
        subject: line,
        text: `${line}.`,
        html: `<p>${escapeHtml(line)}.</p>`,
        idempotencyKey: `on-the-way-${eventId}`,
      },
      unsubscribeUrl,
    );
    if (prepared.outcome === "skipped") {
      log.info("on the way email skipped", { reason: prepared.reason });
      return;
    }
    try {
      await email.send(prepared.message);
    } catch (error) {
      const reason = (error as { reason?: unknown } | null)?.reason;
      if (typeof reason !== "string" || !notRetried.has(reason)) throw error;
      log.error("on the way email failed", { error, reason });
      errorReporter.capture(error, { eventName: event.name, jobId, eventId, reason });
      return;
    }
    log.info("on the way email sent");
  };
