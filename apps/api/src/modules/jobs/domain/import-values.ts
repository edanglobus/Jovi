// Reads one cell of an owner's own file: a day, a price, a phone number. When in doubt it says
// "wrong", never a guess: a bad cell keeps its row out.
// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
import { type ImportDateOrder, toE164 } from "@jovi/shared";

/** One cell of the file. `day` is set on a real date cell. */
export interface FileCell {
  text: string;
  number?: number;
  day?: string;
  /** The value of a merged cell, copied to this row. */
  copied?: boolean;
}

export interface FileRow {
  row: number;
  cells: FileCell[];
}

export interface FileSheet {
  name: string;
  hidden?: boolean;
  rows: FileRow[];
}

/** undefined: nothing in the cell; null: something that is not one. */
export type Read<T> = T | null | undefined;

/** What people write in a cell they have nothing for. */
const NOTHING = /^(-+|—|–|n\/?a|none|no|x|\?+|unknown)$/i;
export const isBlank = (cell: FileCell | undefined): boolean =>
  cell === undefined || cell.text === "" || NOTHING.test(cell.text);

/** $1,000,000: more on one job is a phone number or a date in the wrong column. */
const MAX_CENTS = 100_000_000;
/** Never three digits after the dot: "1.250" is 1,250 in some countries. */
const PRICE =
  /^(-)?\$?\s*(-)?((?:\d+|\d{1,3}(?:,\d{3})+)(?:\.(?:\d{1,2}|\d{4}))?|\.\d{1,2}|\d+,\d{2})\s*(?:\$|usd|dollars?)?$/i;

/** "$1,250.50", 1250.5, "(40)" (below zero, as Excel shows it) -> cents. */
export function centsOf(cell: FileCell | undefined): Read<number> {
  // One price over merged rows was paid once, not once for each row.
  if (cell === undefined || isBlank(cell) || cell.copied) return undefined;
  if (cell.day !== undefined) return null;
  let dollars = cell.number;
  if (dollars === undefined) {
    const inBrackets = /^\((.+)\)$/.exec(cell.text)?.[1];
    const match = PRICE.exec((inBrackets ?? cell.text).replace(/^usd\s*/i, "").trim());
    if (!match?.[3]) return null;
    const below = inBrackets !== undefined || match[1] !== undefined || match[2] !== undefined;
    // Two digits after a comma can't be thousands: some countries write "100,50".
    const digits = match[3].replace(/,(\d{2})$/, ".$1").replaceAll(",", "");
    dollars = Number(digits) * (below ? -1 : 1);
  }
  const cents = Math.round(dollars * 100);
  return Math.abs(cents) <= MAX_CENTS ? cents + 0 : null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** Excel counts days from here; 1990 to 2100 only, so a price is not a day. */
const EXCEL_DAY_ZERO = Date.UTC(1899, 11, 30);
const EXCEL_DAYS = { from: 32_874, to: 73_051 };

function dayText(year: number, month: number, date: number): string | null {
  const full = year < 100 ? 2000 + year : year;
  const at = new Date(Date.UTC(full, month - 1, date));
  const real =
    at.getUTCFullYear() === full && at.getUTCMonth() === month - 1 && at.getUTCDate() === date;
  return real && full >= 1990 && full <= 2100 ? at.toISOString().slice(0, 10) : null;
}

/** 03/04/2026, 3-4-26, 3.4.2026, with or without a time after it. */
const TWO_WAYS = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:[ ,T].*)?$/;

export interface TwoWayDay {
  text: string;
  monthFirst: string | null;
  dayFirst: string | null;
}

export function twoWayDay(cell: FileCell | undefined): TwoWayDay | null {
  if (cell === undefined || cell.day !== undefined) return null;
  const match = TWO_WAYS.exec(cell.text);
  if (!match) return null;
  const [a, b, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return { text: cell.text, monthFirst: dayText(year, a, b), dayFirst: dayText(year, b, a) };
}

/** "2025-03-04" -> "2025-04-03"; null when the day can't be a month. */
export function swappedDay(day: string): string | null {
  const [year = 0, month = 0, date = 0] = day.split("-").map(Number);
  return dayText(year, date, month);
}

/** 1 to 12; 0 when it is no month. */
const monthOf = (word: string) =>
  word === "" ? 0 : MONTHS.indexOf(word.slice(0, 3).toLowerCase()) + 1;

/** "2026-03-14", "Mar 14, 2026", "14 March 2026", also with the weekday before or a time after. */
function writtenDay(written: string): string | null {
  const text = written.replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/i, "");
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ ,T].*)?$/.exec(text);
  if (iso) return dayText(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const [, name = "", date, year] =
    /^([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?:[ ,].*)?$/i.exec(text) ?? [];
  if (monthOf(name)) return dayText(Number(year), monthOf(name), Number(date));
  const [, first, second = "", after] =
    /^(\d{1,2})(?:st|nd|rd|th)?[ -]([a-z]{3,9})\.?,?[ -](\d{4}|\d{2})(?:[ ,].*)?$/i.exec(text) ??
    [];
  return monthOf(second) ? dayText(Number(after), monthOf(second), Number(first)) : null;
}

const excelDay = (number: number) =>
  number < EXCEL_DAYS.from || number > EXCEL_DAYS.to
    ? null
    : new Date(EXCEL_DAY_ZERO + Math.floor(number) * 86_400_000).toISOString().slice(0, 10);

/** The day in the cell as YYYY-MM-DD. */
export function dayOf(cell: FileCell | undefined, order: ImportDateOrder): Read<string> {
  if (cell === undefined || isBlank(cell)) return undefined;
  if (cell.day !== undefined) return cell.day >= "1990" && cell.day <= "2100" ? cell.day : null;
  if (cell.number !== undefined) return excelDay(cell.number);
  const twoWays = twoWayDay(cell);
  if (twoWays) return order === "month_first" ? twoWays.monthFirst : twoWays.dayFirst;
  return writtenDay(cell.text);
}

/** E.164. Excel often keeps a phone number as a number. */
export function phoneOf(cell: FileCell | undefined): Read<string> {
  if (cell === undefined || isBlank(cell)) return undefined;
  // Our own download puts ' before a +, so Excel can't run it.
  const phone = toE164(cell.text.replace(/^'/, "").replace(/^tel:/i, ""));
  return phone.ok ? phone.value : null;
}

/** For comparing words of the file with ours: "Lock out" and "lockout" are the same. */
export const sameWord = (text: string): string =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

const hasLetters = (text: string) => /\p{L}/u.test(text);
/** A name, a kind of job, an address: words, not a day, a price or a phone number. */
export const isWords = (cell: FileCell): boolean =>
  hasLetters(cell.text) &&
  cell.number === undefined &&
  dayOf(cell, "month_first") === null &&
  phoneOf(cell) === null &&
  centsOf(cell) === null;
