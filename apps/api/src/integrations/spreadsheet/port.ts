// Spreadsheet port. Business code builds a plain workbook; only the adapter knows the file format.

/** One cell: text, a number, or empty. */
export type Cell = string | number | null;

export interface Sheet {
  name: string;
  /** The header row. */
  columns: string[];
  rows: Cell[][];
  /** Excel number format by column name, e.g. Amount: "#,##0.00". */
  formats?: Record<string, string>;
}

export interface Workbook {
  sheets: Sheet[];
}

export interface SpreadsheetWriter {
  /** The .xlsx file bytes. */
  write(workbook: Workbook): Promise<Uint8Array>;
}
