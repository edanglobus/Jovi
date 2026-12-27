// Which column of the file is what. A header is only a hint: the values under it must agree, so a
// wrong column never gets in. Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
import type {
  ImportChoices,
  ImportDateOrder,
  ImportFinding,
  ImportKind,
  ImportProblem,
} from "@jovi/shared";
import {
  centsOf,
  dayOf,
  type FileCell,
  type FileRow,
  type FileSheet,
  isBlank,
  isWords,
  phoneOf,
  sameWord,
  swappedDay,
  twoWayDay,
} from "./import-values";

export const MONEY_KINDS: readonly ImportKind[] = ["amount", "quoted", "parts", "tech_pay", "kept"];

const words = (header: string) =>
  header
    .toLowerCase()
    .replace(/['’]/g, "")
    .replaceAll("%", " percent ")
    .replace(/[^\p{L}\p{N}#]+/gu, " ")
    .trim();

const TECH = "tech(nician)?s?|workers?|employees?|contractors?|subcontractors?|guys?";
/** The first line that fits wins. `weak` ones count only when no stronger column is there. */
const HINTS: readonly { kind: ImportKind; fits: RegExp; weak?: boolean }[] = [
  { kind: "skip", fits: /^(why it stayed out|row|#|no|id|status|tax|tips?)$/ },
  { kind: "skip", fits: /\b(method|email|e mail|invoice|zip|state|percent|paid (by|to|with))\b/ },
  { kind: "phone", fits: /\b(tel|cell)?(phone|mobile)s?\b|\b(tel|cell|telephone)\b/ },
  { kind: "skip", fits: /\b(number|no|id)$|#/ },
  { kind: "date", fits: /\bdate\b|^day$|^when$|^(closed|done|finished|completed)( on)?$/ },
  {
    kind: "tech_pay",
    fits: new RegExp(
      `\\b(${TECH})\\b.*\\b(pay|paid|payments?|payout|share|cut|commission|fee|amount|earnings?|price|money)\\b|\\b(pay|paid|payments?|payout|share|commission)\\b.*\\b(${TECH})\\b|^(commission|payout|labor|labour)$`,
    ),
  },
  {
    kind: "kept",
    fits: /\b(net|profit|kept|earnings)\b|^(income|left|left over|balance)$|\b(my|our|company|business|owner|office)s? (share|cut|part|profit|income)\b/,
  },
  { kind: "parts", fits: /\b(parts?|materials?|supplies|hardware)\b|^(costs?|expenses?)$/ },
  {
    kind: "quoted",
    fits: /\b(quoted?|estimated?|estimate|told|asked|first price|start(ing)? price)\b/,
  },
  { kind: "amount", fits: /\b(clos(ing|ed?)|final|charged?|collected|end) (price|amount|total)\b/ },
  {
    kind: "amount",
    fits: /\b(charged|collected|revenue|gross|sales?|total (price|amount|charged|paid))\b/,
    weak: true,
  },
  { kind: "amount", fits: /\b(price|amount|payment)\b/, weak: true },
  { kind: "tech", fits: new RegExp(`\\b(${TECH})\\b|^(done by|assigned( to)?|by)$`) },
  { kind: "address", fits: /\b(address|location|street|city|place)\b|^where$/ },
  { kind: "notes", fits: /\b(notes?|remarks?|comments?|details|memo)\b/ },
  { kind: "customer", fits: /\b(customers?|clients?|company|contact)\b|^((full )?name|who)$/ },
  { kind: "job_type", fits: /\b(jobs?|services?|type|work|task|kind|category)\b|^what$/ },
  { kind: "notes", fits: /^description$/ },
  { kind: "amount", fits: /^(charge|paid|cost to customer|total|sum)( usd)?$/, weak: true },
];

/** Row numbers and our own reason column of an earlier download say nothing about the job. */
const NEVER_KEPT = /^(why it stayed out|row|#|no|id)$/;

const hintOf = (header: string) => HINTS.find((hint) => hint.fits.test(words(header)));

export interface PickedFile {
  /** By column index; "" where the file has none. */
  headers: string[];
  /** Every sheet of the file, with its rows under the headers. */
  sheets: {
    name: string;
    rows: FileRow[];
    hidden: boolean;
    sameColumns: boolean;
    picked: boolean;
  }[];
}

/** Rows on top that may be a title before the headers. */
const HEADER_WITHIN = 20;

/** The row with the most headers we know; none: the first row of words only. */
function headerRow(rows: readonly FileRow[]): FileRow | undefined {
  const top = rows.slice(0, HEADER_WITHIN);
  const known = (row: FileRow) =>
    row.cells.filter((cell) => isWords(cell) && cell.text.length <= 60 && hintOf(cell.text)).length;
  const best = top.reduce<{ row?: FileRow; count: number }>(
    (found, row) => (known(row) > found.count ? { row, count: known(row) } : found),
    { count: 1 },
  );
  if (best.row) return best.row;
  return top.find((row) => {
    const filled = row.cells.filter((cell) => cell.text !== "");
    return filled.length >= 2 && filled.every(isWords);
  });
}

const headersOf = (row: FileRow | undefined) => {
  const headers = (row?.cells ?? []).map((cell) => cell.text);
  while (headers.at(-1) === "") headers.pop();
  return headers;
};
const headerKey = (headers: readonly string[]) => headers.map(sameWord).join("|");
const repeats = (row: FileRow, headers: readonly string[]) =>
  headers.length > 1 &&
  headerKey(row.cells.map((cell) => cell.text)).startsWith(headerKey(headers));

/** Finds the headers of each sheet. The first sheet with known ones says what the others must have. */
export function pickSheets(sheets: readonly FileSheet[], wanted?: readonly string[]): PickedFile {
  const read = sheets.map((sheet) => {
    const header = headerRow(sheet.rows);
    const headers = headersOf(header);
    const rows = sheet.rows.filter((row) => !header || row.row > header.row);
    const hidden = sheet.hidden ?? false;
    return {
      name: sheet.name,
      hidden,
      headers,
      rows: rows.filter((row) => !repeats(row, headers)),
    };
  });
  const score = (one: (typeof read)[number]) =>
    one.rows.length > 0 ? one.headers.filter(hintOf).length : -1;
  const asked = read.filter((sheet) => wanted?.includes(sheet.name));
  const seen = read.filter((sheet) => !sheet.hidden);
  const from = [asked, seen].find((some) => some.length > 0) ?? read;
  const main = [...from].sort((a, b) => score(b) - score(a))[0];
  const mainHeaders = main?.headers ?? [];
  const picked = read.map((sheet) => {
    const sameColumns =
      headerKey(sheet.headers) === headerKey(mainHeaders) && sheet.rows.length > 0;
    return {
      name: sheet.name,
      rows: sheet.rows,
      hidden: sheet.hidden,
      sameColumns,
      picked: sameColumns && (asked.length === 0 ? !sheet.hidden : asked.includes(sheet)),
    };
  });
  const width = Math.max(
    mainHeaders.length,
    ...picked.filter((s) => s.picked).flatMap((s) => s.rows.map((row) => row.cells.length)),
  );
  return {
    headers: Array.from({ length: width }, (_, i) => mainHeaders[i] ?? ""),
    sheets: picked,
  };
}

export const pickedRows = (file: PickedFile) =>
  file.sheets
    .filter((sheet) => sheet.picked)
    .flatMap((sheet) => sheet.rows.map((row) => ({ sheet: sheet.name, ...row })));

/** Under this share of filled cells that fit, the column is a wrong one. */
const FITS_FROM = 0.5;
/** With no header to go by, the values must be much surer. */
const SURE_FROM = 0.8;
/** More different job types, or techs over all the years, than a business has: every row says something else. */
const MOST_KINDS: Partial<Record<ImportKind, number>> = { job_type: 60, tech: 100 };

const fitsKind = (kind: ImportKind, cell: FileCell): boolean => {
  if (kind === "date")
    return dayOf(cell, "month_first") != null || twoWayDay(cell)?.dayFirst != null;
  if (kind === "phone") return phoneOf(cell) != null;
  if (MONEY_KINDS.includes(kind)) return centsOf(cell) != null;
  if (kind === "customer" || kind === "tech" || kind === "job_type" || kind === "address") {
    return isWords(cell);
  }
  return true;
};

interface Filled {
  cells: FileCell[];
  share: (kind: ImportKind) => number;
}
const filledOf = (rows: readonly FileRow[], index: number): Filled => {
  const cells = rows.flatMap((row) => {
    const cell = row.cells[index];
    return cell && !isBlank(cell) ? [cell] : [];
  });
  return {
    cells,
    share: (kind) =>
      cells.length === 0 ? 0 : cells.filter((cell) => fitsKind(kind, cell)).length / cells.length,
  };
};

const REASON_NOT: Partial<Record<ImportKind, ImportFinding["code"]>> = {
  date: "not_dates",
  phone: "not_phones",
};
const notCode = (kind: ImportKind): ImportFinding["code"] =>
  REASON_NOT[kind] ?? (MONEY_KINDS.includes(kind) ? "not_prices" : "not_names");

/** Our pick for each column. */
function suggest(headers: readonly string[], columns: readonly Filled[]): ImportKind[] {
  const taken = new Set<ImportKind>();
  const kinds: ImportKind[] = headers.map(() => "skip");
  const take = (index: number, kind: ImportKind) => {
    kinds[index] = kind;
    if (kind !== "skip") taken.add(kind);
  };
  const agrees = (index: number, kind: ImportKind) =>
    (columns[index]?.share(kind) ?? 0) >= FITS_FROM;
  const hints = headers.map((header) => (header === "" ? undefined : hintOf(header)));
  const open = (index: number) => kinds[index] === "skip";

  headers.forEach((_, index) => {
    const hint = hints[index];
    if (!hint || hint.weak || hint.kind === "skip" || taken.has(hint.kind)) return;
    if (agrees(index, hint.kind)) take(index, hint.kind);
  });
  // "Price" is what was charged, or the price told first when a closing price is there too.
  const isPrice = (index: number) => /\bprice\b/.test(words(headers[index] ?? ""));
  const weak = headers.flatMap((_, index) => (hints[index]?.weak && open(index) ? [index] : []));
  const place = (index: number) =>
    HINTS.findIndex((hint) => hint.fits.test(words(headers[index] ?? "")));
  const byHint = weak.sort((a, b) => place(a) - place(b));
  for (const index of byHint) {
    if (!agrees(index, "amount")) continue;
    if (!taken.has("amount")) take(index, "amount");
    else if (!taken.has("quoted") && isPrice(index)) take(index, "quoted");
  }
  // No header says it, but nearly every value does.
  for (const kind of ["date", "phone"] as const) {
    if (taken.has(kind)) continue;
    const sure = headers.findIndex(
      (_, index) =>
        open(index) &&
        hints[index]?.kind !== "skip" &&
        (columns[index]?.share(kind) ?? 0) >= SURE_FROM,
    );
    if (sure >= 0) take(sure, kind);
  }
  // What we don't know is kept in the job's note, never dropped in silence.
  headers.forEach((header, index) => {
    const spare = hints[index]?.weak || NEVER_KEPT.test(words(header));
    if (header !== "" && open(index) && !spare && columns[index]?.cells.length) {
      kinds[index] = "notes";
    }
  });
  return kinds;
}

/**
 * Excel of one country with dates of another: what could be a date became one the wrong way around, and
 * the rest ("13/04/2025") stayed text. Then no real date has a day after the 12th, and no text can be
 * read two ways. Answers a real date to ask about, as that Excel shows it.
 */
function turnedByExcel(cells: readonly FileCell[], written: ImportDateOrder) {
  const days = cells.flatMap((cell) => cell.day ?? []);
  if (days.length === 0 || days.some((day) => swappedDay(day) === null)) return null;
  const day = days.find((one) => swappedDay(one) !== one);
  const other = day && swappedDay(day);
  if (!day || !other) return null;
  const [year, month, date] = day.split("-").map(Number);
  return written === "day_first"
    ? { text: `${month}/${date}/${year}`, monthFirst: day, dayFirst: other }
    : { text: `${date}/${month}/${year}`, monthFirst: other, dayFirst: day };
}

interface DateOrder {
  order: ImportDateOrder | null;
  question: ReadColumns["dateQuestion"];
  /** The real dates of the file have day and month the wrong way around. */
  turned: boolean;
}

/** Which way the dates of the file are written, or the question when no date tells. */
function readDateOrder(
  rows: readonly FileRow[],
  index: number,
  answer?: ImportDateOrder,
): DateOrder {
  const cells = rows.flatMap((row) => row.cells[index] ?? []);
  const twoWays = cells.flatMap((cell) => twoWayDay(cell) ?? []);
  const monthOnly = twoWays.filter((day) => day.monthFirst && !day.dayFirst).length;
  const dayOnly = twoWays.filter((day) => day.dayFirst && !day.monthFirst).length;
  const unsure = twoWays.find(
    (day) => day.monthFirst && day.dayFirst && day.monthFirst !== day.dayFirst,
  );
  const written: ImportDateOrder = monthOnly > dayOnly ? "month_first" : "day_first";
  if (monthOnly !== dayOnly && !unsure) {
    const question = turnedByExcel(cells, written);
    if (question) return { order: answer ?? null, question, turned: answer === written };
  }
  // Dates of both kinds: the file was written both ways, so the most of them prove nothing.
  if (monthOnly !== dayOnly && (!unsure || Math.min(monthOnly, dayOnly) === 0)) {
    return { order: written, question: null, turned: false };
  }
  if (!unsure) return { order: null, question: null, turned: false };
  const { text, monthFirst, dayFirst } = unsure;
  return {
    order: answer ?? null,
    question: monthFirst && dayFirst ? { text, monthFirst, dayFirst } : null,
    turned: false,
  };
}

const NEEDED: readonly ImportKind[] = ["date", "amount"];
/** One of these must be there, or a row is only a day and a sum. */
export const SAYS_WHAT: readonly ImportKind[] = ["customer", "phone", "address", "job_type"];
const finding = (
  level: ImportFinding["level"],
  code: ImportFinding["code"],
  count: number | null = null,
  kind: ImportKind | null = null,
): ImportFinding => ({ level, code, count, kind });

export interface ReadColumns {
  kinds: ImportKind[];
  /** Column index by kind, for what is matched. */
  at: Partial<Record<ImportKind, number>>;
  /** Every column that goes into the note, with the words to put before its value. */
  notes: { index: number; label: string }[];
  findings: ImportFinding[];
  dateOrder: ImportDateOrder | null;
  /** The real dates of the file have day and month the wrong way around. */
  datesTurned: boolean;
  dateQuestion: { text: string; monthFirst: string; dayFirst: string } | null;
  problem: ImportProblem | null;
}

export function readColumns(
  headers: readonly string[],
  rows: readonly FileRow[],
  choices: ImportChoices,
): ReadColumns {
  const columns = headers.map((_, index) => filledOf(rows, index));
  const ours = suggest(headers, columns);
  const chosen = choices.columns;
  const kinds = chosen
    ? headers.map((_, index) => chosen.find((one) => one.index === index)?.kind ?? "skip")
    : ours;
  const at: ReadColumns["at"] = {};
  kinds.forEach((kind, index) => {
    if (kind !== "skip") at[kind] ??= index;
  });

  const wrong = (index: number, kind: ImportKind) => {
    const column = columns[index];
    return column !== undefined && column.cells.length > 0 && column.share(kind) < FITS_FROM;
  };
  const kindsIn = (index: number) =>
    new Set(columns[index]?.cells.map((cell) => sameWord(cell.text))).size;

  const isMoney = (kind: ImportKind) => MONEY_KINDS.includes(kind);
  /** A column nobody uses that looks like one that is still missing. */
  const unusedFinding = (index: number): ImportFinding => {
    const looks = ours[index];
    return looks && looks !== "skip" && !kinds.some((kind, i) => kind === looks && !wrong(i, kind))
      ? finding("warning", "looks_like", null, looks)
      : finding("none", "not_imported");
  };
  const rowsFinding = (kind: ImportKind, cells: readonly FileCell[]): ImportFinding | null => {
    const bad = cells.filter((cell) => !fitsKind(kind, cell)).length;
    if (bad > 0 && (kind === "date" || kind === "phone" || isMoney(kind))) {
      return finding("warning", "rows_wrong", bad);
    }
    const missing = rows.length - cells.length;
    return NEEDED.includes(kind) && missing > 0
      ? finding("warning", "rows_missing", missing)
      : null;
  };
  const goodFinding = (kind: ImportKind, index: number): ImportFinding => {
    if (kind === "date") return finding("ok", "dates");
    if (kind === "phone") return finding("ok", "phones");
    if (isMoney(kind)) return finding("ok", "prices");
    if (kind === "job_type" || kind === "tech") return finding("ok", "kinds", kindsIn(index));
    const filled = columns[index]?.cells.length ?? 0;
    return filled === rows.length
      ? finding("ok", "all_filled")
      : finding("ok", "rows_filled", filled);
  };
  const findingOf = (kind: ImportKind, index: number): ImportFinding => {
    if (kind === "skip") return unusedFinding(index);
    if (wrong(index, kind)) return finding("error", notCode(kind));
    if (kindsIn(index) > (MOST_KINDS[kind] ?? Number.POSITIVE_INFINITY)) {
      return finding("error", "too_many_kinds", kindsIn(index));
    }
    if (kind === "kept" && at.amount === undefined) return finding("warning", "cannot_check");
    return rowsFinding(kind, columns[index]?.cells ?? []) ?? goodFinding(kind, index);
  };
  const findings = kinds.map(findingOf);

  const dates =
    at.date === undefined
      ? { order: null, question: null, turned: false }
      : readDateOrder(rows, at.date, choices.dateOrder);
  const twice = kinds.find(
    (kind, index) => kind !== "skip" && kind !== "notes" && kinds.indexOf(kind) !== index,
  );
  const wrongAt = findings.findIndex((one) => one.level === "error");
  const missing = NEEDED.find((kind) => at[kind] === undefined);
  const problem = ((): ImportProblem | null => {
    if (wrongAt >= 0) return { code: "wrong_column", kind: kinds[wrongAt] ?? null };
    if (twice) return { code: "same_kind_twice", kind: twice };
    if (missing) return { code: "missing_column", kind: missing };
    if (SAYS_WHAT.every((kind) => at[kind] === undefined)) {
      return { code: "missing_about", kind: "customer" };
    }
    if (dates.question && !dates.order) return { code: "date_order", kind: "date" };
    return null;
  })();
  const notes = kinds.flatMap((kind, index) => {
    if (kind !== "notes") return [];
    const header = headers[index] ?? "";
    return [{ index, label: header === "" || hintOf(header)?.kind === "notes" ? "" : header }];
  });
  return {
    kinds,
    at,
    notes,
    findings,
    dateOrder: dates.order,
    datesTurned: dates.turned,
    dateQuestion: dates.question,
    problem,
  };
}
