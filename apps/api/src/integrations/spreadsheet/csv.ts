// CSV as Excel and Google Sheets write it: quotes, line breaks in quotes, and `,`, `;` or a tab.

/** UTF-8 or UTF-16 with a mark, else UTF-8, else what Windows saves by default. Null: not text. */
export function textOf(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

const DELIMITERS = [",", ";", "\t"] as const;

/** The mark that splits the first lines into the most cells. A quoted one doesn't count. */
function delimiterOf(text: string): string {
  const start = text
    .slice(0, 20_000)
    .replace(/"(?:[^"]|"")*"/g, "")
    .split(/\r\n|\r|\n/)
    .slice(0, 20)
    .join("\n");
  const counted = DELIMITERS.map((mark) => ({ mark, count: start.split(mark).length }));
  return counted.reduce((best, one) => (one.count > best.count ? one : best)).mark;
}

/** One cell or line end at a time: a cell in quotes, or everything up to the next mark. */
const tokens = (mark: string) =>
  new RegExp(`(?:"((?:[^"]|"")*)"?)?([^${mark}\\r\\n]*)(${mark}|\\r\\n|\\r|\\n|$)`, "y");

/** Rows of cells. Stops after `maxRows` rows, so a huge file never fills the memory. */
export function csvRows(text: string, maxRows: number): string[][] {
  const mark = delimiterOf(text);
  const next = tokens(mark);
  const rows: string[][] = [];
  let row: string[] = [];
  while (next.lastIndex < text.length && rows.length < maxRows) {
    const [, quoted = "", plain = "", end] = next.exec(text) ?? [];
    row.push(quoted.replaceAll('""', '"') + plain);
    if (end === mark && next.lastIndex < text.length) continue;
    if (end === mark) row.push("");
    rows.push(row);
    row = [];
  }
  return rows;
}
