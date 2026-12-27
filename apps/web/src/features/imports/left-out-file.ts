// The rows that stayed out, as a CSV that opens in Excel: the file's own columns and the reason, so
// the person fixes them there and imports that file. Our last column is skipped when it comes back.
import type { ImportPicture } from "@jovi/shared";
import { t } from "../../i18n";
import { reasonText } from "./words";

/** A cell Excel would run as a formula is kept as text: the file may hold anybody's words. */
const RUNS = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^-?[\d.,]+$/;
const cellText = (text: string) => {
  const safe = RUNS.test(text) && !PLAIN_NUMBER.test(text) ? `'${text}` : text;
  // Also ; and tab: the Excel of some countries cuts a line there.
  return /[",;\t\n\r]/.test(safe) || safe !== safe.trim()
    ? `"${safe.replaceAll('"', '""')}"`
    : safe;
};

export function leftOutCsv({ columns, leftOut }: ImportPicture): string {
  const width = Math.max(
    ...columns.map((column) => column.index + 1),
    ...leftOut.map((row) => row.cells.length),
  );
  const headers = Array.from(
    { length: width },
    (_, index) => columns.find((column) => column.index === index)?.header ?? "",
  );
  // The ones to fix first.
  const rows = [...leftOut].sort((a, b) => Number(b.needsFix) - Number(a.needsFix));
  const lines = [
    [...headers, t("imports.whyColumn")],
    ...rows.map((row) => [
      ...Array.from({ length: width }, (_, index) => row.cells[index] ?? ""),
      reasonText(row),
    ]),
  ];
  // The mark in front tells Excel it is UTF-8.
  return `\uFEFF${lines.map((line) => line.map(cellText).join(",")).join("\r\n")}\r\n`;
}

export function downloadLeftOut(doc: Document, picture: ImportPicture) {
  const url = URL.createObjectURL(new Blob([leftOutCsv(picture)], { type: "text/csv" }));
  const link = doc.createElement("a");
  link.href = url;
  link.download = t("imports.leftOutFile", { file: picture.fileName.replace(/\.[^.]+$/, "") });
  link.style.display = "none";
  doc.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
