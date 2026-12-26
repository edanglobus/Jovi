import { isDeepStrictEqual } from "node:util";
import type { PdfDocument, PdfWriter } from "./port";

/** Keeps the documents it was asked to build. Like the real writer, the same document and logo give
 * the same bytes. Used in tests. */
export function createFakePdfWriter(): PdfWriter & { built: PdfDocument[] } {
  const built: PdfDocument[] = [];
  return {
    built,
    async write(document, logo) {
      built.push(structuredClone(document));
      const first = built.findIndex((earlier) => isDeepStrictEqual(earlier, document)) + 1;
      const picture = logo ? ` logo ${Buffer.from(logo).toString("base64url")}` : "";
      return { bytes: new TextEncoder().encode(`%PDF-fake ${first}${picture}`), missing: 0 };
    },
  };
}
