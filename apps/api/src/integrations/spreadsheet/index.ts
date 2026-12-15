// Public API of the spreadsheet integration. Pick the adapter here, nowhere else.
import { createExcelJsSpreadsheetWriter } from "./exceljs";
import { createFakeSpreadsheetWriter } from "./fake";
import type { SpreadsheetWriter } from "./port";

export type { Cell, Sheet, SpreadsheetWriter, Workbook } from "./port";
export { createFakeSpreadsheetWriter };

/** No vendor account or secret: every environment builds real files. */
export function createSpreadsheetWriter(): SpreadsheetWriter {
  return createExcelJsSpreadsheetWriter();
}
