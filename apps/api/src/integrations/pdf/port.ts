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
  /** Throws when the file is over PDF_MAX_BYTES. */
  write(document: PdfDocument): Promise<BuiltPdf>;
}

/** Same as the `invoices` bucket and the email attachments take. */
export const PDF_MAX_BYTES = 1024 * 1024;
