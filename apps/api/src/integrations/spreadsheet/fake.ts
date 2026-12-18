import type { SpreadsheetWriter, Workbook } from "./port";

/** Keeps the workbooks it was asked to build. Used in tests and local dev. */
export function createFakeSpreadsheetWriter(): SpreadsheetWriter & { built: Workbook[] } {
  const built: Workbook[] = [];
  return {
    built,
    async write(workbook) {
      built.push(structuredClone(workbook));
      return new TextEncoder().encode(`fake workbook ${built.length}`);
    },
  };
}
