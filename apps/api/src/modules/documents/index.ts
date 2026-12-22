// Module: documents. Invoices (B335, light F16): lines, number, versions, frozen once sent, paid
// marked by hand. Publishes InvoiceSent (outbox); its PDF and email are slice 2.
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import type { OutboxDeliverer } from "../../platform/outbox";
import { createInvoicesRepo } from "./adapters/db/invoices.repo";
import { mountInvoiceRoutes } from "./adapters/http/invoices.routes";
import { sendInvoice } from "./application/send-invoice";

export { mountInvoiceRoutes };

export function createDocumentsModule(deps: {
  db: Db;
  outbox: Pick<OutboxDeliverer, "deliverDue">;
}) {
  const invoices = createInvoicesRepo(deps.db);
  // The other calls only pass through: the database functions hold their rules.
  return { ...invoices, send: sendInvoice({ invoices, outbox: deps.outbox }) };
}
