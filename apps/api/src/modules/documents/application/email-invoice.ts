// Queue handler of 'documents.email_invoice' (B410): builds the PDF of a sent invoice, saves it,
// then emails it. The save comes first, so what the customer has is always on file.
// Spec: agent-os/specs/2026-12-22-2107-invoice-pdf-email
import { notRetriedReason } from "../../../platform/email-failure";
import type { Logger } from "../../../platform/logger";
import type { ErrorReporter } from "../../../platform/monitoring";
import type { QueueRun } from "../../../platform/queue";
import type { InvoiceEmail } from "../../messaging";
import { invoiceDocument } from "./invoice-document";
import { invoiceFile } from "./invoice-file";
import type { InvoiceFileWriter, InvoicesRepo, InvoiceToEmail, PdfPort } from "./ports";
import type { EmailInvoicePayload } from "./queue-kinds";

export interface EmailInvoiceDeps {
  invoices: Pick<InvoicesRepo, "toEmail">;
  pdf: PdfPort;
  files: InvoiceFileWriter;
  sendInvoiceEmail: (email: InvoiceEmail) => Promise<void>;
  logger: Logger;
  errorReporter: ErrorReporter;
}

/** Marked paid after the send: the frozen PDF still says it is due, so the email says so. */
function paidStatus(paid: boolean, paidWith: InvoiceToEmail["paidWith"]): InvoiceEmail["paid"] {
  if (!paid) return "no";
  return paidWith ? "when_sent" : "later";
}

/**
 * Idempotent: a retry saves the same bytes to the same path and sends with the same key and
 * body. A database, PDF or Storage error, or a provider that is down, throws, so the queue tries
 * again. Logs ids, counts and reasons only, never a name, an address, the path or a text.
 */
export const emailInvoice =
  (deps: EmailInvoiceDeps): QueueRun<EmailInvoicePayload> =>
  async ({ id: queueItemId, businessId, payload }, { signal }) => {
    const { invoiceId, emailId, paid, logoId } = payload;
    const ids = { queueItemId, businessId, invoiceId, emailId };
    const log = deps.logger.child(ids);

    const answer = await deps.invoices.toEmail({ businessId, invoiceId });
    if (answer.outcome === "skipped") {
      log.info("invoice email skipped", { reason: answer.reason });
      return;
    }
    const { invoice } = answer;
    const { bytes, missing } = await deps.pdf.write(invoiceDocument(invoice));
    if (missing > 0) log.warn("invoice pdf lacks letters", { missing });
    signal.throwIfAborted();
    // A replaced version too: people can still open older PDFs.
    await deps.files.save(invoiceFile(businessId, invoiceId), bytes, signal);
    if (invoice.replaced) {
      log.info("invoice email skipped", { reason: "replaced" });
      return;
    }
    signal.throwIfAborted();
    try {
      await deps.sendInvoiceEmail({
        businessId,
        emailId,
        to: invoice.sentTo,
        business: { ...invoice.business, logoId },
        number: invoice.number,
        totalCents: invoice.totalCents,
        paid: paidStatus(paid, invoice.paidWith),
        pdf: bytes,
      });
    } catch (error) {
      const reason = notRetriedReason(error);
      if (reason === undefined) throw error;
      log.error("invoice email failed", { error, reason });
      deps.errorReporter.capture(error, { ...ids, reason });
      return;
    }
    log.info("invoice email sent", { reason: "sent" });
  };
