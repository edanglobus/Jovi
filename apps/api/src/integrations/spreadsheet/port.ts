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

/** One cell of a file somebody gave us. `text` is what a person reads in it, on one line. */
export interface ReadCell {
  text: string;
  number?: number;
  /** A real date cell, as YYYY-MM-DD. */
  day?: string;
  /** The value of a merged cell, copied to the rows and columns under it. */
  copied?: boolean;
}

export interface ReadRow {
  /** The number Excel shows beside it, from 1. */
  row: number;
  cells: ReadCell[];
}

export interface ReadSheet {
  name: string;
  hidden: boolean;
  /** Only rows that hold something. */
  rows: ReadRow[];
}

/** Why a file can't be read. */
export type ReadProblem =
  | "not_supported"
  | "password"
  | "broken"
  | "empty"
  | "too_many_rows"
  | "too_big";

export type ReadAnswer = { ok: true; sheets: ReadSheet[] } | { ok: false; problem: ReadProblem };

export interface SpreadsheetReader {
  /** Reads an .xlsx or CSV file of a stranger: every limit is checked before it is unpacked. */
  read(bytes: Uint8Array, limits: { rows: number }): Promise<ReadAnswer>;
}
