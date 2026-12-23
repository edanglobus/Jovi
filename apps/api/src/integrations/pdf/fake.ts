import { isDeepStrictEqual } from "node:util";
import type { PdfDocument, PdfWriter } from "./port";

/** Keeps the documents it was asked to build. Like the real writer, the same document gives the same
 * bytes. Used in tests. */
export function createFakePdfWriter(): PdfWriter & { built: PdfDocument[] } {
  const built: PdfDocument[] = [];
  return {
    built,
    async write(document) {
      built.push(structuredClone(document));
      const first = built.findIndex((earlier) => isDeepStrictEqual(earlier, document)) + 1;
      return { bytes: new TextEncoder().encode(`%PDF-fake ${first}`), missing: 0 };
    },
  };
}
