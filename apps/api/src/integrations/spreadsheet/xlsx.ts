// Reads the values of an .xlsx, and nothing else of it. Our own few lines and not ExcelJS: a stranger's
// file can hang ExcelJS or change `Object.prototype` with a name, a merge or a column of any size.
// So names from the file are only keys of a `Map`, and no number in it decides how much we make.
import { posix } from "node:path";
import { oneLine } from "@jovi/shared";
import { SaxesParser } from "saxes";
import { cellOfDay, cellOfFormat, kindOfFormat, type NumberKind } from "./cell-format";
import { textOf } from "./csv";
import type { ReadCell, ReadRow, ReadSheet } from "./port";
import { Refused } from "./refused";
import type { Zip } from "./unzip";

export interface XlsxLimits {
  /** Rows that hold something, all sheets together. */
  rows: number;
  columns: number;
  cellLength: number;
  /** Letters of all cells together. */
  text: number;
  textCell: (text: string) => ReadCell;
}

type Attributes = Record<string, string>;
interface Handlers {
  open?: (name: string, attributes: Attributes) => void;
  text?: (text: string) => void;
  close?: (name: string) => void;
}
const bare = (name: string) => name.slice(name.indexOf(":") + 1);

/** Walks a part. Throws when it isn't XML. */
function walk(part: Buffer | undefined, on: Handlers) {
  if (!part) return;
  const xml = textOf(part);
  if (xml === null) throw new Error("not XML");
  const parser = new SaxesParser();
  parser.on("opentag", (tag) => on.open?.(bare(tag.name), tag.attributes as Attributes));
  parser.on("text", (text) => on.text?.(text));
  parser.on("cdata", (text) => on.text?.(text));
  parser.on("closetag", (tag) => on.close?.(bare(tag.name)));
  parser.write(xml).close();
}

/** Excel writes marks that XML can't hold as _x000D_. */
const unmarked = (text: string) =>
  text.replace(/_x([0-9a-f]{4})_/gi, (mark: string, code: string) => {
    const at = Number.parseInt(code, 16);
    // Half an emoji is no text the database takes.
    return at < 32 ? " " : at >= 0xd800 && at <= 0xdfff ? mark : String.fromCharCode(at);
  });

/** Joins the pieces of a text, up to the most a cell may hold. How it is read out (`rPh`) is not in it. */
function textPieces(most: number) {
  let text = "";
  let reading = false;
  let aloud = false;
  return {
    open(name: string) {
      if (name === "rPh") aloud = true;
      else if (name === "t") reading = !aloud;
    },
    text(piece: string) {
      if (reading && text.length < most) text += piece.slice(0, most - text.length);
    },
    close(name: string) {
      if (name === "rPh") aloud = false;
      else if (name === "t") reading = false;
    },
    take() {
      const whole = text;
      text = "";
      return whole;
    },
  };
}

function sharedTexts(part: Buffer | undefined, most: number): string[] {
  const texts: string[] = [];
  const pieces = textPieces(most);
  walk(part, {
    ...pieces,
    close(name) {
      pieces.close(name);
      if (name === "si") texts.push(pieces.take());
    },
  });
  return texts;
}

/** What a number stands for, by the style of its cell. */
function numberKinds(part: Buffer | undefined): NumberKind[] {
  const kindOf = new Map<string, NumberKind>();
  const kinds: NumberKind[] = [];
  let inCells = false;
  walk(part, {
    open(name, { numFmtId = "0", formatCode = "" }) {
      if (name === "cellXfs") inCells = true;
      else if (name === "numFmt") kindOf.set(numFmtId, kindOfFormat(Number(numFmtId), formatCode));
      else if (name === "xf" && inCells) {
        kinds.push(kindOf.get(numFmtId) ?? kindOfFormat(Number(numFmtId), undefined));
      }
    },
    close(name) {
      if (name === "cellXfs") inCells = false;
    },
  });
  return kinds;
}

interface SheetEntry {
  name: string;
  hidden: boolean;
  path: string;
}
const WORKBOOK = "xl/workbook.xml";

function sheetList(zip: Zip) {
  const targets = new Map<string, string>();
  walk(zip.part("xl/_rels/workbook.xml.rels"), {
    open(name, { Id, Target }) {
      if (name === "Relationship" && Id && Target) {
        targets.set(Id, posix.resolve("/xl", Target).slice(1));
      }
    },
  });
  const sheets: SheetEntry[] = [];
  const seen = new Set<string>();
  let from1904 = false;
  walk(zip.part(WORKBOOK), {
    open(name, attributes) {
      if (name === "workbookPr") from1904 = /^(1|true)$/.test(attributes.date1904 ?? "");
      if (name !== "sheet") return;
      const id = Object.entries(attributes).find(([key]) => key.endsWith(":id"))?.[1];
      const path = targets.get(id ?? "");
      // Each part once: a short list could name one big part a thousand times.
      if (path === undefined || seen.has(path)) return;
      seen.add(path);
      const hidden = attributes.state !== undefined && attributes.state !== "visible";
      sheets.push({ name: oneLine(attributes.name ?? ""), hidden, path });
    },
  });
  return { sheets, from1904 };
}

/** "C7" -> column 2 and row 7; null when it is no place. */
function placeOf(ref: string | undefined): { column: number; row: number } | null {
  const [, letters, digits] = /^\$?([A-Z]{1,3})\$?(\d{1,7})$/.exec(ref ?? "") ?? [];
  if (!letters) return null;
  const column = [...letters].reduce((sum, one) => sum * 26 + one.charCodeAt(0) - 64, 0) - 1;
  return { column, row: Number(digits) };
}

interface Merge {
  top: number;
  left: number;
  bottom: number;
  right: number;
}
function mergeOf(ref: string | undefined): Merge | null {
  const [from, to] = (ref ?? "").split(":").map(placeOf);
  // The wrong way around is no merge.
  if (!from || !to || to.row < from.row || to.column < from.column) return null;
  return { top: from.row, left: from.column, bottom: to.row, right: to.column };
}

/** One for all: a wide sheet has far more empty cells than full ones. */
const EMPTY: ReadCell = Object.freeze({ text: "" });
const fill = (row: ReadRow, upTo: number) => {
  while (row.cells.length < upTo) row.cells.push(EMPTY);
};
/** A formula the program that made the file never worked out: not an empty cell, and no number. */
const NOT_WORKED_OUT: ReadCell = Object.freeze({ text: "a formula" });
const holdsSomething = (row: ReadRow) => row.cells.some((cell) => cell.text !== "");
/** Looks at merged cells, all merges together. */
const MAX_MERGE_STEPS = 1_000_000;

/** A merged cell shows one value over many: each row that holds something has it, marked as a copy. */
function spread(rows: readonly ReadRow[], merges: readonly Merge[], columns: number) {
  const indexOf = new Map(rows.map((row, index) => [row.row, index]));
  let steps = 0;
  const copyTo = (row: ReadRow, copy: ReadCell, from: number, to: number) => {
    for (let at = from; at <= to; at++) {
      fill(row, at);
      row.cells[at] = copy;
    }
    steps += Math.max(to - from, 0) + 2;
    if (steps > MAX_MERGE_STEPS) throw new Refused("too_big");
  };
  for (const { top, left, bottom, right } of merges) {
    const first = indexOf.get(top);
    const value = rows[first ?? -1]?.cells[left];
    if (first === undefined || !value?.text) continue;
    const copy: ReadCell = { ...value, copied: true };
    for (let index = first; index < rows.length; index++) {
      const row = rows[index];
      if (!row || row.row > bottom) break;
      copyTo(row, copy, index === first ? left + 1 : left, Math.min(right, columns - 1));
    }
  }
}

interface Book {
  shared: readonly string[];
  kinds: readonly NumberKind[];
  from1904: boolean;
  limits: XlsxLimits;
}

/** One cell, as its type says. */
function cellOf(book: Book, type: string, style: string | undefined, raw: string): ReadCell {
  const { textCell } = book.limits;
  if (raw === "") return EMPTY;
  if (type === "s") return textCell(unmarked(book.shared[Number(raw)] ?? ""));
  if (type === "b") return { text: raw === "1" ? "yes" : "no" };
  if (type === "d" && /^\d{4}-\d{2}-\d{2}/.test(raw)) return cellOfDay(raw.slice(0, 10));
  const number = type === "n" ? Number(raw) : Number.NaN;
  if (!Number.isFinite(number)) return textCell(unmarked(raw));
  return cellOfFormat(number, book.kinds[Number(style ?? 0)] ?? "number", book.from1904);
}

/** What is left of the file's limits. */
interface Room {
  text: number;
  rows: number;
}

function readRowsOf(part: Buffer | undefined, book: Book, room: Room): ReadRow[] {
  const { limits } = book;
  const rows: ReadRow[] = [];
  const merges: Merge[] = [];
  const pieces = textPieces(limits.cellLength);
  let row: ReadRow = { row: 0, cells: [] };
  let cell: { at: number; type: string; style: string | undefined } | null = null;
  let inValue = false;
  let hasNoResult = false;
  let value = "";

  const opened: Record<"row" | "c" | "f" | "v" | "mergeCell", (attributes: Attributes) => void> = {
    row({ r }) {
      const number = Number(r);
      // Rows go down. A number that doesn't is not trusted.
      const next = Number.isInteger(number) && number > row.row ? number : row.row + 1;
      row = { row: next, cells: [] };
    },
    c({ r, t = "n", s }) {
      cell = { at: placeOf(r)?.column ?? row.cells.length, type: t, style: s };
      value = "";
      hasNoResult = false;
    },
    f() {
      hasNoResult = true;
    },
    v() {
      hasNoResult = false;
      inValue = cell !== null;
    },
    mergeCell({ ref }) {
      const merge = mergeOf(ref);
      if (merge) merges.push(merge);
    },
  };
  const closed: Record<"row" | "c" | "v", () => void> = {
    row() {
      if (!holdsSomething(row)) return;
      rows.push(row);
      room.rows--;
      if (room.rows < 0) throw new Refused("too_many_rows");
    },
    c() {
      const inline = pieces.take();
      if (!cell || cell.at >= limits.columns) return;
      const read = hasNoResult
        ? NOT_WORKED_OUT
        : cellOf(book, cell.type, cell.style, inline || value);
      fill(row, cell.at);
      row.cells[cell.at] = read;
      room.text -= read.text.length;
      if (room.text < 0) throw new Refused("too_big");
    },
    v() {
      inValue = false;
    },
  };
  walk(part, {
    open(name, attributes) {
      if (Object.hasOwn(opened, name)) opened[name as keyof typeof opened](attributes);
      else pieces.open(name);
    },
    text(text) {
      if (inValue && value.length < limits.cellLength) value += text;
      else pieces.text(text);
    },
    close(name) {
      if (Object.hasOwn(closed, name)) closed[name as keyof typeof closed]();
      else pieces.close(name);
    },
  });
  spread(rows, merges, limits.columns);
  return rows;
}

/** Every sheet that holds something. Throws `Refused`, or any error when the file is broken. */
export function readWorkbook(zip: Zip, limits: XlsxLimits): ReadSheet[] {
  const { sheets, from1904 } = sheetList(zip);
  const book: Book = {
    shared: sharedTexts(zip.part("xl/sharedStrings.xml"), limits.cellLength),
    kinds: numberKinds(zip.part("xl/styles.xml")),
    from1904,
    limits,
  };
  const room = { text: limits.text, rows: limits.rows };
  return sheets
    .map(({ name, hidden, path }) => ({
      name,
      hidden,
      rows: readRowsOf(zip.part(path), book, room),
    }))
    .filter((sheet) => sheet.rows.length > 0);
}
export const isWorkbook = (zip: Zip) => zip.has(WORKBOOK);
