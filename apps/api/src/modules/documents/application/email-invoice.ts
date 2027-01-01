// Queue handler of 'documents.email_invoice' (B410): builds the PDF of a sent invoice, saves it,
// then emails it. The save comes first, so what the customer has is always on file. How the email
// ended is settled on the invoice (B451). The saved PDF is always the invoice as it was sent; one
// marked paid later is emailed as a paid copy, which is never saved (B452). One held back by the daily
// limit is marked as waiting (B525); marked paid or undone meanwhile, the database puts a new email in
// its place when its turn comes (B693). One canceled meanwhile is saved, not sent (B591). A PDF that is
// too big fails at once (B704). The logo is read once and never stops the invoice: without it the PDF has
// the business name only (B454).
// Specs: agent-os/specs/2026-12-22-2107-invoice-pdf-email, 2026-12-23-0321-invoice-email-failed,
// 2026-12-23-0850-invoice-pdf-paid-logo, 2026-12-25-1901-email-waits-for-tomorrow,
// 2026-12-26-0140-invoice-too-big, 2026-12-26-0430-invoice-waits-paid,
// 2026-12-26-1400-cancel-invoice, 2026-12-26-1700-invoice-logo
import { notRetriedReason } from "../../../platform/email-failure";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import type { QueueRun } from "../../../platform/queue";
import { TryLater } from "../../../platform/try-later";
import type { InvoiceEmail } from "../../messaging";
import { invoiceDocument, type PaidMark, paidWhenSent } from "./invoice-document";
import { invoiceFile } from "./invoice-file";
import {
  type InvoiceFileWriter,
  type InvoicesRepo,
  PDF_TOO_BIG,
  type PdfPort,
  type ReadInvoiceLogo,
} from "./ports";
import type { EmailInvoicePayload } from "./queue-kinds";
import { settleFailedEmail } from "./settle-failed-email";

export interface EmailInvoiceDeps {
  invoices: Pick<InvoicesRepo, "toEmail" | "holdEmail" | "settleEmail">;
  pdf: PdfPort;
  files: InvoiceFileWriter;
  readInvoiceLogo: ReadInvoiceLogo;
  sendInvoiceEmail: (email: InvoiceEmail) => Promise<void>;
  logger: Logger;
  errorReporter: ErrorReporter;
}

const samePaid = (a: PaidMark | null, b: PaidMark | null) => a?.on === b?.on && a?.with === b?.with;

/** Why this email must not go out, or null. */
function whyNotSent(answer: Awaited<ReturnType<InvoicesRepo["toEmail"]>>) {
  if (answer.outcome === "skipped") return answer.reason;
  if (answer.invoice.canceled) return "canceled";
  if (answer.invoice.replaced) return "replaced";
  return answer.invoice.newerEmail ? "newer_email" : null;
}

type EmailInvoiceItem = Parameters<QueueRun<EmailInvoicePayload>>[0];

/** Trying again can't help: reports it once and marks the invoice. */
async function failForGood(
  deps: EmailInvoiceDeps,
  item: EmailInvoiceItem,
  error: unknown,
  reason: string,
) {
  const { id: queueItemId, businessId, payload } = item;
  const { invoiceId, emailId } = payload;
  const ids = { queueItemId, businessId, invoiceId, emailId };
  deps.logger.child(ids).error("invoice email failed", { error, reason });
  deps.errorReporter.capture(error, { ...ids, reason });
  await settleFailedEmail(deps)(item);
}

/** Marks why the email did not go out. Throws again when the queue must try it later. */
async function notSent(
  deps: EmailInvoiceDeps,
  item: EmailInvoiceItem,
  log: Logger,
  error: unknown,
) {
  const { businessId, payload } = item;
  const { invoiceId, emailId } = payload;
  if (error instanceof TryLater) {
    // Only what the owner sees: without it the email waits all the same.
    try {
      await deps.invoices.holdEmail({ businessId, invoiceId, emailId, until: error.at });
    } catch (failure) {
      log.warn("invoice email wait not saved", { error: failure });
    }
  }
  const reason = notRetriedReason(error);
  if (reason === undefined) throw error;
  await failForGood(deps, item, error, reason);
}

/** By its shape: application code may not import integrations. */
const isTooBig = (error: unknown) =>
  (error as { reason?: unknown } | null | undefined)?.reason === PDF_TOO_BIG;

/**
 * Idempotent: a retry saves to the same path and sends with the same key. Its bytes differ only when
 * one try had no logo; the provider then keeps the first email (B722). A database, PDF or Storage error, or a provider that is down, throws, so the queue tries
 * again. Logs ids, counts and reasons only, never a name, an address, the path or a text.
 */
const buildAndSend =
  (deps: EmailInvoiceDeps): QueueRun<EmailInvoicePayload> =>
  async (item, { signal }) => {
    const { id: queueItemId, businessId, payload } = item;
    const { invoiceId, emailId, paid, logoId, paidMark } = payload;
    const log = deps.logger.child({ queueItemId, businessId, invoiceId, emailId });

    const read = () => deps.invoices.toEmail({ businessId, invoiceId, emailId });
    const skipped = (reason: string) => log.info("invoice email skipped", { reason });
    const answer = await read();
    if (answer.outcome === "skipped") return skipped(answer.reason);
    const { invoice } = answer;
    let logo: Uint8Array | null = null;
    const leaveOutLogo = (reason: string, errorName?: string) => {
      logo = null;
      log.warn("invoice logo left out", { reason, ...(errorName ? { errorName } : {}) });
    };
    if (logoId) {
      const found = await deps.readInvoiceLogo(businessId, logoId, signal);
      signal.throwIfAborted();
      if (found.ok) logo = found.value;
      else leaveOutLogo(found.error);
    }
    const build = async (mark: PaidMark | null) => {
      const built = await deps.pdf.write(invoiceDocument(invoice, mark), logo);
      if (built.missing > 0) log.warn("invoice pdf lacks letters", { missing: built.missing });
      if (built.logoLeftOut) leaveOutLogo(built.logoLeftOut, built.logoError);
      return built.bytes;
    };
    const asSent = paidWhenSent(invoice);
    const saved = await build(asSent);
    signal.throwIfAborted();
    // A replaced or canceled version too: people can still open older PDFs.
    await deps.files.save(invoiceFile(businessId, invoiceId), saved, signal);
    const early = whyNotSent(answer);
    if (early) return skipped(early);
    // From the item, not the row, so an undo between two tries changes nothing. Asked for as unpaid, it
    // never says paid, also when the saved PDF does (B693).
    const mark = paid ? (paidMark ?? asSent) : null;
    const emailed = samePaid(mark, asSent) ? saved : await build(mark);
    // Again right before the send: the PDF and the save take a while.
    const late = whyNotSent(await read());
    if (late) return skipped(late);
    signal.throwIfAborted();
    try {
      await deps.sendInvoiceEmail({
        businessId,
        emailId,
        to: invoice.sentTo,
        business: { ...invoice.business, logoId },
        number: invoice.number,
        totalCents: invoice.totalCents,
        paid,
        jobAddress: invoice.jobAddress,
        pdf: emailed,
      });
    } catch (error) {
      return notSent(deps, item, log, error);
    }
    log.info("invoice email sent", { reason: "sent" });
    // Clears the mark of an earlier try. An error here sends again with the same key: one email.
    await deps.invoices.settleEmail({ businessId, invoiceId, emailId, failed: false });
  };

/** The same invoice always gives the same file, so one that is too big is not tried again (B704). */
export const emailInvoice =
  (deps: EmailInvoiceDeps): QueueRun<EmailInvoicePayload> =>
  async (item, run) => {
    try {
      await buildAndSend(deps)(item, run);
    } catch (error) {
      if (!isTooBig(error)) throw error;
      await failForGood(deps, item, error, PDF_TOO_BIG);
    }
  };
