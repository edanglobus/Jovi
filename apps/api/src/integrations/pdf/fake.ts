import type { PdfDocument, PdfWriter } from "./port";

/** Keeps the documents it was asked to build. Used in tests. */
export function createFakePdfWriter(): PdfWriter & { built: PdfDocument[] } {
  const built: PdfDocument[] = [];
  return {
    built,
    async write(document) {
      built.push(structuredClone(document));
      return { bytes: new TextEncoder().encode(`%PDF-fake ${built.length}`), missing: 0 };
    },
  };
}
