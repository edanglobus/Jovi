// Reads a file somebody dropped on the page: .xlsx (`xlsx.ts`) or CSV (`csv.ts`).
import { oneLine } from "@jovi/shared";
import { csvRows, textOf } from "./csv";
import type { ReadAnswer, ReadCell, ReadProblem, ReadRow, SpreadsheetReader } from "./port";
import { Refused } from "./refused";
import { openZip } from "./unzip";
import { isWorkbook, readWorkbook } from "./xlsx";

const MAX_UNPACKED_BYTES = 12 * 1024 * 1024;
const MAX_COLUMNS = 100;
const MAX_CELL_LENGTH = 2_000;
/** Letters in all cells together: one long text can stand in every cell of a small .xlsx. */
const MAX_TEXT = 5_000_000;
/** Empty and title rows on top of the rows that count. */
const SPARE_ROWS = 200;

const no = (problem: ReadProblem): ReadAnswer => ({ ok: false, problem });
const startsWith = (bytes: Uint8Array, magic: number[]) => magic.every((b, i) => bytes[i] === b);
const isZip = (bytes: Uint8Array) => startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]);
/** The old Office box: an .xls, or an .xlsx with a password inside. */
const isOldOffice = (bytes: Uint8Array) => startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0]);
const LOCKED = Buffer.from("EncryptedPackage", "utf16le");

/** The ' that Excel and our own file of left-out rows put before text that looks like a formula. */
const TEXT_MARK = /^'(?=[=+\-@])/;
/** Cut to the most a cell may hold, never in the middle of an emoji. */
const wholeStart = (text: string, most: number) =>
  text.length <= most ? text : text.slice(0, most).replace(/[\ud800-\udbff]$/, "");
const textCell = (text: string): ReadCell => ({
  text: oneLine(wholeStart(text, MAX_CELL_LENGTH)).replace(TEXT_MARK, ""),
});

const holdsSomething = (row: ReadRow) => row.cells.some((cell) => cell.text !== "");

function readXlsx(bytes: Uint8Array, maxRows: number): ReadAnswer {
  try {
    const zip = openZip(bytes, MAX_UNPACKED_BYTES);
    if (!zip) return no("broken");
    if (!isWorkbook(zip)) return no("not_supported");
    const sheets = readWorkbook(zip, {
      rows: maxRows,
      columns: MAX_COLUMNS,
      cellLength: MAX_CELL_LENGTH,
      text: MAX_TEXT,
      textCell,
    });
    return sheets.length === 0 ? no("empty") : { ok: true, sheets };
  } catch (error) {
    return no(error instanceof Refused ? error.problem : "broken");
  }
}

function readCsv(bytes: Uint8Array, maxRows: number): ReadAnswer {
  const text = textOf(bytes);
  // A web page saved as .xls is text too, and never a table we can read.
  if (text === null || /^\s*(<|%PDF|\{\\rtf)/i.test(text.slice(0, 200))) return no("not_supported");
  const rows = csvRows(text.replace(/^\uFEFF/, ""), maxRows * 2)
    .map((cells, i) => ({ row: i + 1, cells: cells.slice(0, MAX_COLUMNS).map(textCell) }))
    .filter(holdsSomething);
  if (rows.length === 0) return no("empty");
  return rows.length > maxRows
    ? no("too_many_rows")
    : { ok: true, sheets: [{ name: "", hidden: false, rows }] };
}

export function createFileReader(): SpreadsheetReader {
  return {
    async read(bytes, limits) {
      const maxRows = limits.rows + SPARE_ROWS;
      if (bytes.length === 0) return no("empty");
      if (isZip(bytes)) return readXlsx(bytes, maxRows);
      if (isOldOffice(bytes)) {
        return no(Buffer.from(bytes).includes(LOCKED) ? "password" : "not_supported");
      }
      return readCsv(bytes, maxRows);
    },
  };
}
