// Module: documents. Invoices (B335, light F16): lines, number, versions, frozen once sent, paid
// marked by hand; a sent one becomes a PDF and an email on the queue (B410), and an email that failed
// for good is marked (B451). Publishes InvoiceSent (outbox).
// This file is the only public door into the module. Other modules import from here only.
import type { FileStorage, StorageWriter } from "../../integrations/storage";
import type { Db } from "../../platform/db";
import type { OutboxDeliverer } from "../../platform/outbox";
import { type QueueHandlerEntry, queueHandler } from "../../platform/queue";
import type { RateLimits } from "../../platform/rate-limit";
import { createInvoicesRepo } from "./adapters/db/invoices.repo";
import { mountInvoiceRoutes as mountRoutes } from "./adapters/http/invoices.routes";
import { createInvoiceFileWriter, createInvoiceLinkSigner } from "./adapters/storage/invoice-files";
import { type EmailInvoiceDeps, emailInvoice } from "./application/email-invoice";
import { pdfLink } from "./application/pdf-link";
import { emailInvoiceKind, invoiceEmailFailedKind } from "./application/queue-kinds";
import { sendInvoice } from "./application/send-invoice";
import { settleFailedEmail } from "./application/settle-failed-email";

export function createDocumentsModule(deps: {
  db: Db;
  outbox: Pick<OutboxDeliverer, "deliverDue">;
  rateLimits: RateLimits;
}) {
  const invoices = createInvoicesRepo(deps.db, deps.rateLimits);
  // The other calls only pass through: the database functions hold their rules.
  return { ...invoices, send: sendInvoice({ invoices, outbox: deps.outbox }) };
}
type DocumentsModule = ReturnType<typeof createDocumentsModule>;

export function mountInvoiceRoutes(
  app: Parameters<typeof mountRoutes>[0],
  invoices: DocumentsModule,
  deps: { storage: FileStorage },
) {
  const signer = createInvoiceLinkSigner(deps.storage);
  mountRoutes(app, {
    invoices,
    pdfLink: pdfLink({ invoices, signer }),
  });
}

/**
 * The module's queue handlers. `writer` holds the secret key: only email_invoice gets it, never
 * the routes (ADR 0015). The same goes for `readInvoiceLogo`, which reads through the logo reader.
 */
export function documentsQueueHandlers(
  invoices: DocumentsModule,
  { writer, ...deps }: Omit<EmailInvoiceDeps, "invoices" | "files"> & { writer: StorageWriter },
): QueueHandlerEntry[] {
  const files = createInvoiceFileWriter(writer);
  return [
    queueHandler(emailInvoiceKind, emailInvoice({ ...deps, invoices, files })),
    queueHandler(invoiceEmailFailedKind, settleFailedEmail({ invoices, logger: deps.logger })),
  ];
}
