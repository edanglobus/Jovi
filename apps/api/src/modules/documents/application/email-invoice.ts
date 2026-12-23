// Queue handler of 'documents.email_invoice' (B410): builds the PDF of a sent invoice, saves it,
// then emails it. The save comes first, so what the customer has is always on file. How the email
// ended is settled on the invoice (B451). The saved PDF is always the invoice as it was sent; one
// marked paid later is emailed as a paid copy, which is never saved (B452).
// Specs: agent-os/specs/2026-12-22-2107-invoice-pdf-email, 2026-12-23-0321-invoice-email-failed,
// 2026-12-23-0850-invoice-pdf-paid-logo
import { notRetriedReason } from "../../../platform/email-failure";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import type { QueueRun } from "../../../platform/queue";
import type { InvoiceEmail } from "../../messaging";
import { invoiceDocument, type PaidMark, paidWhenSent } from "./invoice-document";
import { invoiceFile } from "./invoice-file";
import type { InvoiceFileWriter, InvoicesRepo, PdfPort } from "./ports";
import type { EmailInvoicePayload } from "./queue-kinds";
import { settleFailedEmail } from "./settle-failed-email";

export interface EmailInvoiceDeps {
  invoices: Pick<InvoicesRepo, "toEmail" | "settleEmail">;
  pdf: PdfPort;
  files: InvoiceFileWriter;
  sendInvoiceEmail: (email: InvoiceEmail) => Promise<void>;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/** later: an item with no paid mark (queued before B452), so its PDF still says it is due. */
function paidStatus(paid: boolean, onPdf: PaidMark | null): InvoiceEmail["paid"] {
  if (!paid) return "no";
  return onPdf ? "when_sent" : "later";
}

const samePaid = (a: PaidMark | null, b: PaidMark | null) => a?.on === b?.on && a?.with === b?.with;

/**
 * Idempotent: a retry saves the same bytes to the same path and sends with the same key and
 * body. A database, PDF or Storage error, or a provider that is down, throws, so the queue tries
 * again. Logs ids, counts and reasons only, never a name, an address, the path or a text.
 */
export const emailInvoice =
  (deps: EmailInvoiceDeps): QueueRun<EmailInvoicePayload> =>
  async (item, { signal }) => {
    const { id: queueItemId, businessId, payload } = item;
    const { invoiceId, emailId, paid, logoId, paidMark } = payload;
    const ids = { queueItemId, businessId, invoiceId, emailId };
    const log = deps.logger.child(ids);

    const answer = await deps.invoices.toEmail({ businessId, invoiceId });
    if (answer.outcome === "skipped") {
      log.info("invoice email skipped", { reason: answer.reason });
      return;
    }
    const { invoice } = answer;
    const build = async (mark: PaidMark | null) => {
      const { bytes, missing } = await deps.pdf.write(invoiceDocument(invoice, mark));
      if (missing > 0) log.warn("invoice pdf lacks letters", { missing });
      return bytes;
    };
    const asSent = paidWhenSent(invoice);
    const saved = await build(asSent);
    signal.throwIfAborted();
    // A replaced version too: people can still open older PDFs.
    await deps.files.save(invoiceFile(businessId, invoiceId), saved, signal);
    if (invoice.replaced) {
      log.info("invoice email skipped", { reason: "replaced" });
      return;
    }
    // From the item, not the row, so an undo between two tries changes nothing.
    const mark = paidMark ?? asSent;
    const emailed = samePaid(mark, asSent) ? saved : await build(mark);
    signal.throwIfAborted();
    try {
      await deps.sendInvoiceEmail({
        businessId,
        emailId,
        to: invoice.sentTo,
        business: { ...invoice.business, logoId },
        number: invoice.number,
        totalCents: invoice.totalCents,
        paid: paidStatus(paid, mark),
        pdf: emailed,
      });
    } catch (error) {
      const reason = notRetriedReason(error);
      if (reason === undefined) throw error;
      log.error("invoice email failed", { error, reason });
      deps.errorReporter.capture(error, { ...ids, reason });
      await settleFailedEmail(deps)(item);
      return;
    }
    log.info("invoice email sent", { reason: "sent" });
    // Clears the mark of an earlier try. An error here sends again with the same key: one email.
    await deps.invoices.settleEmail({ businessId, invoiceId, emailId, failed: false });
  };
