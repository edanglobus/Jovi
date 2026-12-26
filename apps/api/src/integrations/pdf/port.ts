// PDF port. Business code gives a document already put in words; only the adapter does layout.

export interface PdfDocument {
  /** address: one entry per printed line. phone, note and questions are left out when null. */
  business: { name: string; address: string[]; phone: string | null };
  /** "No. 1042". */
  number: string;
  date: string;
  billTo: string[];
  lines: { text: string; quantity: string; unit: string; total: string }[];
  /** Subtotal, tax and the total; the last one prints large. */
  sums: { label: string; value: string }[];
  note: string | null;
  /** Under the total: how it is or was paid. */
  status: string;
  questions: string | null;
  /** ISO time. The only time in the file, so the same document always gives the same bytes. */
  madeAt: string;
}

export interface BuiltPdf {
  bytes: Uint8Array;
  /** Characters the font has no letter for; each prints as "?". */
  missing: number;
}

export interface PdfWriter {
  /** Throws PdfTooBig when the file is over PDF_MAX_BYTES. */
  write(document: PdfDocument): Promise<BuiltPdf>;
}

/** Same as the `invoices` bucket and the email attachments take. */
export const PDF_MAX_BYTES = 1024 * 1024;

/** The same document always gives the same file, so trying again can't help. */
export class PdfTooBig extends Error {
  override name = "PdfTooBig";
  /** Safe to log. Callers read it by its shape. */
  readonly reason = "pdf_too_big";
  constructor() {
    super(`the PDF is over ${PDF_MAX_BYTES} bytes`);
  }
}
