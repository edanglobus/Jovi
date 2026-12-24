import type { InvoiceFile } from "./ports";

export const INVOICES_BUCKET = "invoices";

/** The same path documents.may_read_invoice and files.stale_files know. */
export const invoiceFile = (businessId: string, invoiceId: string): InvoiceFile => ({
  bucket: INVOICES_BUCKET,
  path: `${businessId}/${invoiceId}.pdf`,
});

/** The name the browser saves it under. Only the number: links carry no business or customer name. */
export const invoiceFileName = (number: number) => `Invoice ${number}.pdf`;
