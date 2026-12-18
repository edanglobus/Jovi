// Receipt email and receipt page (B126, product spec F6, ADR 0020 points 1, 4 and 5): when a job
// is closed done, the customer gets one email in the business's name with a link to a read-only
// receipt page. The close never waits for it: a jobs trigger writes JobDone to the outbox and
// this listener sends after the commit. An unsubscribed address still gets its receipt.
// Spec: agent-os/specs/2026-12-19-0135-receipt-email
import { type Cents, formatMoney } from "@jovi/shared";
import { z } from "zod";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import { composeCustomerEmail } from "./customer-email";
import { escapeHtml } from "./html";
import type { EmailPort, ReceiptPageFacts, ReceiptRepo } from "./ports";

/** Written by the jobs trigger queue_receipt (migration 20261219095000): ids only. */
export interface JobDone {
  name: "JobDone";
  businessId: string;
  occurredAt: string;
  payload: { jobId: string; eventId: string };
}

const payloadSchema = z.object({ jobId: z.uuid(), eventId: z.uuid() });

interface Deps {
  receipts: ReceiptRepo;
  email: EmailPort;
  /** Stable links: a retried send carries the same key, so it must carry the same body. */
  unsubscribeUrl: (businessId: string, email: string) => string;
  receiptUrl: (businessId: string, jobId: string) => string;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/** Provider answers that a retry can't fix (EmailSendFailed reasons; checked by shape). */
const notRetried = new Set(["rejected", "not_allowed"]);

/** "Dec 17, 2026" in the business's time zone. */
export const receiptDate = (at: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(at));

const money = (cents: number) => formatMoney(cents as Cents);

/**
 * JobDone: one receipt email when the customer gave an email. Throws on a database error or an
 * unavailable provider, so the outbox retries; the same event twice carries one idempotency key
 * and the same body. Logs ids and reasons only, never the address, a name or the text.
 */
export const sendReceipt =
  ({ receipts, email, unsubscribeUrl, receiptUrl, logger, errorReporter }: Deps) =>
  async (event: { name: string; businessId: string; payload: unknown }) => {
    const { jobId, eventId } = payloadSchema.parse(event.payload);
    const log = logger.child({
      eventName: event.name,
      businessId: event.businessId,
      jobId,
      eventId,
    });
    const facts = await receipts.facts(event.businessId, jobId, eventId);
    if (facts.outcome === "skipped") {
      log.info("receipt email skipped", { reason: facts.reason });
      return;
    }
    const thanks = `Thanks for choosing ${facts.name}.`;
    const line = `${facts.title} · ${receiptDate(facts.closedAt, facts.timeZone)} · ${money(facts.amountCents)} paid`;
    const link = receiptUrl(event.businessId, jobId);
    const prepared = composeCustomerEmail(
      facts,
      {
        businessId: event.businessId,
        to: facts.to,
        kind: "receipt",
        subject: `Your receipt from ${facts.name}`,
        text: [thanks, line, `Your receipt: ${link}`].join("\n\n"),
        html: `<p>${escapeHtml(thanks)}</p><p>${escapeHtml(line)}</p><p><a href="${escapeHtml(link)}">Your receipt</a></p>`,
        idempotencyKey: `receipt-${eventId}`,
      },
      unsubscribeUrl,
    );
    if (prepared.outcome === "skipped") {
      log.info("receipt email skipped", { reason: prepared.reason });
      return;
    }
    try {
      await email.send(prepared.message);
    } catch (error) {
      const reason = (error as { reason?: unknown } | null)?.reason;
      if (typeof reason !== "string" || !notRetried.has(reason)) throw error;
      log.error("receipt email failed", { error, reason });
      errorReporter.capture(error, { eventName: event.name, jobId, eventId, reason });
      return;
    }
    log.info("receipt email sent");
  };

/** The receipt page's facts for a token that checked out (the page reads them with no caller). */
export const receiptPage =
  ({
    receipts,
    readToken,
  }: {
    receipts: ReceiptRepo;
    readToken: (token: string) => { businessId: string; jobId: string } | null;
  }) =>
  async (token: string): Promise<ReceiptPageFacts> => {
    const target = readToken(token);
    if (target === null) return { outcome: "not_found" };
    return receipts.page(target.businessId, target.jobId);
  };
