// Estimate email (B333, light F16): a sent estimate goes to the customer in the business's name,
// with a link to the page where they approve or decline it. The send never waits for it:
// jobs.send_estimate writes EstimateSent to the outbox and this listener sends after the commit. An
// unsubscribed address still gets it: the customer asked for this work. How each email ended is settled in
// the database, which marks a failed one and tells the owner (B532).
// Specs: agent-os/specs/2026-12-23-1332-estimate-approve-page, 2026-12-23-2155-estimate-email-failed,
// 2026-12-25-1901-email-waits-for-tomorrow
import { formatMoney, usPhoneText } from "@jovi/shared";
import { z } from "zod";
import type { EmailCap } from "../../../platform/email-cap";
import { escapeHtml } from "../../../platform/html";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import {
  composeCustomerEmail,
  type LogoUrl,
  notRetriedReason,
  type ReplyAddress,
  type WebAddress,
} from "./customer-email";
import { saveWait } from "./email-wait";
import type { CountedEmailPort, EstimateEmailFacts, EstimateRepo } from "./ports";
import { receiptDate } from "./receipt";
import { sendKey } from "./send-key";

/** Written by jobs.send_estimate and resend_estimate: ids only. */
export interface EstimateSent {
  name: "EstimateSent";
  businessId: string;
  occurredAt: string;
  /** emailId: not there when it was written before B532. */
  payload: { estimateId: string; emailId?: string };
}

const payloadSchema = z.object({ estimateId: z.uuid(), emailId: z.uuid().optional() });

interface Deps {
  estimates: EstimateRepo;
  email: CountedEmailPort;
  emailCap: EmailCap;
  /** Stable links: a retried send carries the same key, so it must carry the same body. */
  unsubscribeUrl: (businessId: string, email: string) => string;
  /** inbox: the hash of the address this email goes to. The link works only while it is saved. */
  estimateUrl: (businessId: string, estimateId: string, inbox: string) => string;
  logoUrl?: LogoUrl | undefined;
  webAddress: WebAddress;
  replyAddress: ReplyAddress;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/** "Smart lock install" inside a sentence; "ECU reset" stays. */
const midSentence = (title: string) =>
  /^[A-Z][a-z]/.test(title) ? `${title[0]?.toLowerCase()}${title.slice(1)}` : title;

// Mail apps read only inline styles. Colors are those of the design (packages/tokens).
const look = {
  words: "font-family:system-ui,sans-serif;color:#0E1B2B",
  box: "background:#F7F6F3;border-radius:12px;padding:16px;margin:16px 0",
  quiet: "color:#5A6270",
  total: "font-size:32px;font-weight:700;color:#0E1B2B",
  button:
    "display:block;padding:14px 16px;border:1px solid #0E1B2B;border-radius:999px;color:#0E1B2B;font-weight:600;text-align:center;text-decoration:none",
};

/** How to ask, only by what the customer can use; null: nothing. */
function questionsLine(phone: string | null, canReply: boolean) {
  const number = phone && usPhoneText(phone);
  if (canReply) return `Questions? Reply to this email${number ? ` or call ${number}` : ""}.`;
  return number ? `Questions? Call ${number}.` : null;
}

/** The words, once as text and once as HTML. */
function bodyOf(
  facts: Extract<EstimateEmailFacts, { outcome: "send" }>,
  link: string,
  canReply: boolean,
) {
  const firstName = facts.customerName?.trim().split(/\s+/)[0];
  const hello = firstName ? `Hi ${firstName},` : "Hi,";
  const street = facts.jobAddress.split(",")[0]?.trim();
  const intro = `Here is your estimate for the ${midSentence(facts.title)} at ${street}. Tap below to see the items and approve it.`;
  const number = `Estimate E-${facts.number}`;
  const total = formatMoney(facts.totalCents);
  const validUntil = `Valid until ${receiptDate(facts.validUntil, facts.timeZone)}`;
  const button = "View and approve";
  const questions = questionsLine(facts.phone, canReply);
  return {
    text: [
      hello,
      intro,
      [number, total, validUntil].join("\n"),
      `${button}: ${link}`,
      ...(questions ? [questions] : []),
    ].join("\n\n"),
    html: [
      `<div style="${look.words}"><p>${escapeHtml(hello)}</p><p>${escapeHtml(intro)}</p>`,
      `<div style="${look.box}"><div style="${look.quiet}">${number}</div>`,
      `<div style="${look.total}">${total}</div><div style="${look.quiet}">${validUntil}</div></div>`,
      `<p><a href="${escapeHtml(link)}" style="${look.button}">${button}</a></p>`,
      questions ? `<p>${escapeHtml(questions)}</p>` : "",
      "</div>",
    ].join(""),
  };
}

/**
 * EstimateSent: one email per send or resend while it can still be decided, only the newest. Throws
 * on a database error or an unavailable provider, so the outbox retries. Over the daily cap (B467) it
 * waits for the next day and is marked so (B525). Logs ids and reasons only, never the address, a name,
 * the price or the link.
 */
export const sendEstimateEmail =
  ({
    estimates,
    email,
    emailCap,
    unsubscribeUrl,
    estimateUrl,
    logoUrl,
    webAddress,
    replyAddress,
    logger,
    errorReporter,
  }: Deps) =>
  async (event: { name: string; businessId: string; payload: unknown }) => {
    const { businessId } = event;
    const { estimateId, emailId = null } = payloadSchema.parse(event.payload);
    const log = logger.child({ eventName: event.name, businessId, estimateId, emailId });
    // A database error throws: the retry carries the same key and body, so still one email.
    const settle = async (failed: boolean) => {
      const settled = await estimates.settleEmail({ businessId, estimateId, emailId, failed });
      if (settled.outcome === "unchanged") return;
      log.info("estimate email settled", {
        outcome: settled.outcome,
        count: settled.outcome === "failed" ? settled.notifications : 0,
      });
    };
    const facts = await estimates.facts(businessId, estimateId, emailId);
    if (facts.outcome === "skipped") {
      log.info("estimate email skipped", { reason: facts.reason });
      return;
    }
    const key =
      emailId === null ? `estimate-${estimateId}` : sendKey("estimate", emailId, facts.inbox);
    const replyTo = await replyAddress(businessId);
    const prepared = composeCustomerEmail(
      facts,
      {
        businessId,
        to: facts.to,
        kind: "estimate",
        subject: `Your estimate from ${facts.name}: ${formatMoney(facts.totalCents)}`,
        ...bodyOf(facts, estimateUrl(businessId, estimateId, facts.inbox), replyTo !== null),
        replyTo,
        idempotencyKey: key,
      },
      { unsubscribeUrl, logoUrl, webAddress },
    );
    if (prepared.outcome === "skipped") {
      log.info("estimate email skipped", { reason: prepared.reason });
      return settle(true);
    }
    try {
      await emailCap.takeOrWait({ kind: "estimate", businessId, key });
      await email.send({ businessId, message: prepared.message });
    } catch (error) {
      const hold = (until: Date) => estimates.holdEmail({ businessId, estimateId, emailId, until });
      await saveWait(error, { hold, log, what: "estimate email" });
      const reason = notRetriedReason(error);
      if (reason === undefined) throw error;
      log.error("estimate email failed", { error, reason });
      errorReporter.capture(error, { eventName: event.name, estimateId, reason });
      return settle(true);
    }
    log.info("estimate email sent", { reason: "sent" });
    await settle(false);
  };
