// Public API of the spreadsheet integration. Pick the adapter here, nowhere else.
import { createExcelJsSpreadsheetWriter } from "./exceljs";
import { createFakeSpreadsheetWriter } from "./fake";
import type { SpreadsheetReader, SpreadsheetWriter } from "./port";
import { createFileReader } from "./read-file";

export type {
  Cell,
  ReadAnswer,
  ReadCell,
  ReadRow,
  ReadSheet,
  Sheet,
  SpreadsheetReader,
  SpreadsheetWriter,
  Workbook,
} from "./port";
export { createFakeSpreadsheetWriter };

/** No vendor account or secret: every environment builds real files. */
export function createSpreadsheetWriter(): SpreadsheetWriter {
  return createExcelJsSpreadsheetWriter();
}

/** Reads files the owner gives us. No vendor either, so there is no fake: tests read real files. */
export function createSpreadsheetReader(): SpreadsheetReader {
  return createFileReader();
}
