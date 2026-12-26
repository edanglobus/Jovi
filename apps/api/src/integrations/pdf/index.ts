// Public API of the PDF integration. Pick the adapter here, nowhere else.
import { createFakePdfWriter } from "./fake";
import { createPdfKitWriter } from "./pdfkit";
import type { PdfWriter } from "./port";

export type { BuiltPdf, PdfDocument, PdfWriter } from "./port";
export { PdfTooBig } from "./port";
export { createFakePdfWriter };

/** No vendor account or secret: every environment builds real files. Throws without its fonts. */
export function createPdfWriter(): PdfWriter {
  return createPdfKitWriter();
}
