// Reads a file somebody dropped on the page: .xlsx with ExcelJS, CSV with our own few lines.
import { oneLine } from "@jovi/shared";
import ExcelJS from "exceljs";
import { csvRows, textOf } from "./csv";
import type { ReadAnswer, ReadCell, ReadProblem, ReadRow, SpreadsheetReader } from "./port";
import { checkZip } from "./zip-size";

const MAX_UNPACKED_BYTES = 12 * 1024 * 1024;
const MAX_COLUMNS = 100;
const MAX_CELL_LENGTH = 2_000;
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
const textCell = (text: string): ReadCell => ({
  text: oneLine(text.slice(0, MAX_CELL_LENGTH)).replace(TEXT_MARK, ""),
});

const cellOfNumber = (number: number): ReadCell => ({
  text: String(Number(number.toPrecision(15))),
  number,
});

/** What ExcelJS keeps in a cell: a value, or an object around one. */
function cellOf(value: ExcelJS.CellValue): ReadCell {
  if (value === null || value === undefined) return { text: "" };
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return { text: "" };
    const day = value.toISOString().slice(0, 10);
    return { text: day, day };
  }
  if (typeof value === "number") return cellOfNumber(value);
  if (typeof value === "string") return textCell(value);
  if (typeof value === "boolean") return { text: value ? "yes" : "no" };
  if ("richText" in value) return textCell(value.richText.map((part) => part.text).join(""));
  if ("text" in value) return cellOf(value.text as ExcelJS.CellValue);
  if ("result" in value) return cellOf(value.result as ExcelJS.CellValue);
  // A formula with no saved result, or an error like #REF!: nothing we can trust.
  if ("error" in value) return { text: String(value.error) };
  return { text: "" };
}

const holdsSomething = (row: ReadRow) => row.cells.some((cell) => cell.text !== "");

async function readXlsx(bytes: Uint8Array, maxRows: number): Promise<ReadAnswer> {
  const names = new Set<string>();
  const zip = checkZip(bytes, MAX_UNPACKED_BYTES, names);
  if (zip !== "ok") return no(zip);
  if (!names.has("xl/workbook.xml")) return no("not_supported");
  const book = new ExcelJS.Workbook();
  try {
    await book.xlsx.load(bytes as unknown as ExcelJS.Buffer, {
      ignoreNodes: ["dataValidations", "conditionalFormatting", "drawing", "legacyDrawing"],
    });
  } catch {
    return no("broken");
  }
  let count = 0;
  const sheets = book.worksheets
    .map((sheet) => {
      const rows: ReadRow[] = [];
      sheet.eachRow((from, number) => {
        const cells: ReadCell[] = [];
        const width = Math.min(from.cellCount, MAX_COLUMNS);
        for (let i = 1; i <= width; i++) cells.push(cellOf(from.getCell(i).value));
        const row = { row: number, cells };
        if (holdsSomething(row)) rows.push(row);
      });
      count += rows.length;
      return { name: oneLine(sheet.name), hidden: sheet.state !== "visible", rows };
    })
    .filter((sheet) => sheet.rows.length > 0);
  if (count > maxRows) return no("too_many_rows");
  return sheets.length === 0 ? no("empty") : { ok: true, sheets };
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
  // One big file at a time: two together could fill the memory of the whole API.
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = (run: () => Promise<ReadAnswer>) => {
    const turn = last.then(run);
    last = turn.catch(() => undefined);
    return turn;
  };
  return {
    async read(bytes, limits) {
      const maxRows = limits.rows + SPARE_ROWS;
      if (bytes.length === 0) return no("empty");
      if (isZip(bytes)) return inTurn(() => readXlsx(bytes, maxRows));
      if (isOldOffice(bytes)) {
        return no(Buffer.from(bytes).includes(LOCKED) ? "password" : "not_supported");
      }
      return readCsv(bytes, maxRows);
    },
  };
}
