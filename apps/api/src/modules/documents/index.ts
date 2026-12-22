// Module: documents. Invoices (B335, light F16): lines, number, versions, frozen once sent, paid
// marked by hand; a sent one becomes a PDF and an email on the queue (B410). Publishes
// InvoiceSent (outbox).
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
import { emailInvoiceKind } from "./application/queue-kinds";
import { sendInvoice } from "./application/send-invoice";

export function createDocumentsModule(deps: {
  db: Db;
  outbox: Pick<OutboxDeliverer, "deliverDue">;
}) {
  const invoices = createInvoicesRepo(deps.db);
  // The other calls only pass through: the database functions hold their rules.
  return { ...invoices, send: sendInvoice({ invoices, outbox: deps.outbox }) };
}
type DocumentsModule = ReturnType<typeof createDocumentsModule>;

export function mountInvoiceRoutes(
  app: Parameters<typeof mountRoutes>[0],
  invoices: DocumentsModule,
  deps: { storage: FileStorage; rateLimits: RateLimits },
) {
  const signer = createInvoiceLinkSigner(deps.storage);
  mountRoutes(app, {
    invoices,
    pdfLink: pdfLink({ invoices, signer }),
    rateLimits: deps.rateLimits,
  });
}

/**
 * The module's queue handlers. `writer` holds the secret key: only this handler gets it, never
 * the routes (ADR 0015).
 */
export function documentsQueueHandlers(
  invoices: DocumentsModule,
  { writer, ...deps }: Omit<EmailInvoiceDeps, "invoices" | "files"> & { writer: StorageWriter },
): QueueHandlerEntry[] {
  const files = createInvoiceFileWriter(writer);
  return [queueHandler(emailInvoiceKind, emailInvoice({ ...deps, invoices, files }))];
}
