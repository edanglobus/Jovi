// Receipt email and receipt page (B126, product spec F6, ADR 0020 points 1, 4 and 5): when the owner
// sends it (B717), the customer gets an email in the business's name with a link to a read-only
// receipt page. A close sends none. messaging.ask_receipt writes JobDone to the outbox and
// this listener sends after the commit. An unsubscribed address still gets its receipt.
// Specs: agent-os/specs/2026-12-19-0135-receipt-email, 2026-12-26-0810-receipt-email-waits,
// 2026-12-26-0845-owner-sends-receipt
import { type Cents, formatMoney, type PaymentMethod } from "@jovi/shared";
import { z } from "zod";
import type { EmailCap } from "../../../platform/email-cap";
import { emailAmount, emailButton, emailLine, emailRows } from "../../../platform/email-html";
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
import { helloLine } from "./email-words";
import type {
  CountedEmailPort,
  ReceiptFacts,
  ReceiptLines,
  ReceiptPageFacts,
  ReceiptRepo,
} from "./ports";
import { sendKey } from "./send-key";

/** Written by messaging.ask_receipt (migration 20261227080000): ids only. */
export interface JobDone {
  name: "JobDone";
  businessId: string;
  occurredAt: string;
  payload: { jobId: string; eventId: string; sendId?: string };
}

const payloadSchema = z.object({
  jobId: z.uuid(),
  eventId: z.uuid(),
  /** New on each ask, so sending again is a new email. An event from before B717 has none. */
  sendId: z.uuid().optional(),
});

interface Deps {
  receipts: ReceiptRepo;
  email: CountedEmailPort;
  emailCap: EmailCap;
  /** Stable links: a retried send carries the same key, so it must carry the same body. */
  unsubscribeUrl: (businessId: string, email: string) => string;
  /** inbox: the hash of the address this email goes to. The link works only while it is saved. */
  receiptUrl: (businessId: string, jobId: string, inbox: string) => string;
  /** B148: the logo link; not set, no logo. */
  logoUrl?: LogoUrl | undefined;
  webAddress: WebAddress;
  replyAddress: ReplyAddress;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/** "Dec 17, 2026" in the business's time zone. */
export const receiptDate = (at: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(at));

interface Paid {
  title: string;
  amountCents: Cents;
  lines: ReceiptLines | null;
}

/** In the middle of "Paid by card, Dec 28, 2026"; Zelle and Venmo are names. */
const PAID_WITH: Record<PaymentMethod, string> = {
  cash: "Paid in cash",
  card: "Paid by card",
  zelle: "Paid with Zelle",
  venmo: "Paid with Venmo",
  check: "Paid by check",
};

/** What the customer paid for, before tax: the job, or the job, the fee and the parts (B1009). */
export function paidLines({ title, amountCents, lines }: Paid): { label: string; value: string }[] {
  if (lines === null) return [{ label: title, value: formatMoney(amountCents) }];
  return [
    { label: title, value: formatMoney(lines.jobCents) },
    ...(lines.serviceFeeCents > 0
      ? [{ label: "Service fee", value: formatMoney(lines.serviceFeeCents) }]
      : []),
    ...lines.parts.map((part) => ({
      label: part.quantity > 1 ? `${part.name} x${part.quantity}` : part.name,
      value: formatMoney(part.amountCents),
    })),
  ];
}

/** The words, once as text and once as HTML. The parts inside the price are the business's own, so not said. */
function bodyOf(facts: Extract<ReceiptFacts, { outcome: "send" }>, link: string) {
  const hello = helloLine(facts.customerName);
  const thanks = `Thanks for choosing ${facts.name}. Here is your receipt.`;
  const total = formatMoney((facts.amountCents + facts.taxCents) as Cents);
  const how = facts.paymentMethod ? PAID_WITH[facts.paymentMethod] : "Paid";
  const paid = `${how}, ${receiptDate(facts.closedAt, facts.timeZone)}`;
  const rows = [
    ...paidLines(facts),
    ...(facts.taxCents > 0 ? [{ label: "Tax", value: formatMoney(facts.taxCents) }] : []),
    { label: "Total", value: total },
  ];
  const lines = rows.map(({ label, value }) => `${label}: ${value}`).join("\n");
  return {
    text: [hello, thanks, `${total}\n${paid}`, lines, `Your receipt: ${link}`].join("\n\n"),
    html: {
      body: [
        emailLine(hello),
        emailLine(thanks),
        emailAmount(total, paid),
        emailRows(rows),
        emailButton("Open the receipt", link),
      ].join(""),
    },
  };
}

/**
 * JobDone: one receipt email to the customer's saved address. Throws on a database error or an
 * unavailable provider, so the outbox retries; the same event twice carries one idempotency key
 * and the same body. Over the daily cap (B467) it waits for the next day. A wait and a failure are saved
 * for the job's page (B692). Logs ids and reasons only, never the address, a name or the text.
 */
export const sendReceipt =
  ({
    receipts,
    email,
    emailCap,
    unsubscribeUrl,
    receiptUrl,
    logoUrl,
    webAddress,
    replyAddress,
    logger,
    errorReporter,
  }: Deps) =>
  async (event: { name: string; businessId: string; payload: unknown }) => {
    const { jobId, eventId, sendId } = payloadSchema.parse(event.payload);
    const log = logger.child({
      eventName: event.name,
      businessId: event.businessId,
      jobId,
      eventId,
    });
    const facts = await receipts.facts(event.businessId, jobId, eventId);
    if (facts.outcome === "skipped") {
      log.info("receipt email skipped", { reason: facts.reason });
      // The owner asked for this one: they see that it did not go out.
      if (sendId) await receipts.markFailed(event.businessId, jobId);
      return;
    }
    const link = receiptUrl(event.businessId, jobId, facts.inbox);
    const key = sendKey("receipt", sendId ?? eventId, facts.inbox);
    const prepared = composeCustomerEmail(
      facts,
      {
        businessId: event.businessId,
        to: facts.to,
        kind: "receipt",
        subject: `Your receipt from ${facts.name}`,
        ...bodyOf(facts, link),
        replyTo: await replyAddress(event.businessId),
        idempotencyKey: key,
      },
      { unsubscribeUrl, logoUrl, webAddress },
    );
    if (prepared.outcome === "skipped") {
      log.info("receipt email skipped", { reason: prepared.reason });
      return receipts.markFailed(event.businessId, jobId);
    }
    try {
      await emailCap.takeOrWait({ kind: "receipt", businessId: event.businessId, key });
      await email.send({ businessId: event.businessId, message: prepared.message });
    } catch (error) {
      const hold = (until: Date) => receipts.hold(event.businessId, jobId, until);
      await saveWait(error, { hold, log, what: "receipt email" });
      const reason = notRetriedReason(error);
      if (reason === undefined) throw error;
      log.error("receipt email failed", { error, reason });
      errorReporter.capture(error, { eventName: event.name, jobId, eventId, reason });
      return receipts.markFailed(event.businessId, jobId);
    }
    // A failing mark throws so the outbox retries; the retry keeps the idempotency key (one email).
    await receipts.markSent(event.businessId, jobId);
    log.info("receipt email sent", { reason: "sent" });
  };

/** What the page shows: the facts, plus the logo link when there is one to show (B148). */
export type ReceiptPage =
  | (Exclude<ReceiptPageFacts, { outcome: "not_found" }> & { logoUrl: string | null })
  | { outcome: "not_found" };

/** The receipt page's facts for a token that checked out (the page reads them with no caller). */
export const receiptPage =
  ({
    receipts,
    readToken,
    logoUrl,
  }: {
    receipts: ReceiptRepo;
    readToken: (
      token: string,
    ) => { businessId: string; jobId: string; inbox?: string | undefined } | null;
    logoUrl?: LogoUrl | undefined;
  }) =>
  async (token: string): Promise<ReceiptPage> => {
    const target = readToken(token);
    if (target === null) return { outcome: "not_found" };
    const facts = await receipts.page(target.businessId, target.jobId, target.inbox ?? null);
    if (facts.outcome === "not_found") return facts;
    const logo = facts.logoId && logoUrl ? logoUrl(target.businessId, facts.logoId) : null;
    return { ...facts, logoUrl: logo };
  };
