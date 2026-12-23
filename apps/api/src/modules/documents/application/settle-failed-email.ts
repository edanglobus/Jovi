// An invoice email that failed for good (B451): the database marks the invoice and tells the owner,
// once. Runs for a parked email (queue item 'documents.invoice_email_failed') and right after a
// refused one. Spec: agent-os/specs/2026-12-23-0321-invoice-email-failed
import type { Logger } from "../../../platform/logger";
import type { QueueItem } from "../../../platform/queue";
import type { InvoicesRepo } from "./ports";
import type { InvoiceEmailFailedPayload } from "./queue-kinds";

interface Deps {
  invoices: Pick<InvoicesRepo, "settleEmail">;
  logger: Logger;
}

/** Safe to repeat. A database error throws, so the queue retries. Logs ids, the outcome and the
 * count of notices only. */
export const settleFailedEmail =
  ({ invoices, logger }: Deps) =>
  async ({ id: queueItemId, businessId, payload }: QueueItem<InvoiceEmailFailedPayload>) => {
    const { invoiceId, emailId } = payload;
    const answer = await invoices.settleEmail({ businessId, invoiceId, emailId, failed: true });
    logger
      .child({ queueItemId, businessId, invoiceId, emailId })
      .info("failed invoice email settled", {
        outcome: answer.outcome,
        count: answer.outcome === "failed" ? answer.notifications : 0,
      });
  };
