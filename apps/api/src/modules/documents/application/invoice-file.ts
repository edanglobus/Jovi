import type { InvoiceFile } from "./ports";

export const INVOICES_BUCKET = "invoices";

/** The same path documents.may_read_invoice and files.stale_files know. */
export const invoiceFile = (businessId: string, invoiceId: string): InvoiceFile => ({
  bucket: INVOICES_BUCKET,
  path: `${businessId}/${invoiceId}.pdf`,
});
