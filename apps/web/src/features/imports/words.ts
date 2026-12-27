// The import in words: what we found in a column, why a row stays out, and what stops it.
import {
  type Cents,
  formatMoney,
  type ImportColumn,
  type ImportFileProblem,
  type ImportLeftOut,
  type ImportPicture,
  type ImportRowReason,
  importFileProblems,
} from "@jovi/shared";
import { type TextKey, t } from "../../i18n";

const LOCALE = "en-US";

export const money = (cents: number) =>
  formatMoney(cents as Cents, LOCALE, "USD", { trimZeroCents: true });
export const count = (value: number) => value.toLocaleString(LOCALE);

/** For a text with a count: its plural form, and the number with its comma. */
export const many = (value: number) => ({ count: value, shown: count(value) });

const dateWords = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: "UTC" });
  return (day: string) => format.format(new Date(`${day}T00:00:00Z`));
};
/** "Mar 14, 2025" */
export const dayText = dateWords({ month: "short", day: "numeric", year: "numeric" });
/** "March 4, 2026" */
export const longDay = dateWords({ month: "long", day: "numeric", year: "numeric" });
const monthYear = dateWords({ month: "long", year: "numeric" });
/** "Mar", for a bar of the months. */
export const shortMonth = (month: string) => dateWords({ month: "short" })(`${month}-01`);

/** "March 2025 to November 2026", or one month. */
export function monthsText(first: string, last: string): string {
  const [from, to] = [monthYear(first), monthYear(last)];
  return from === to ? from : t("imports.months", { from, to });
}

/** "312 jobs" */
export const jobsText = (jobs: number) => t("imports.jobs", many(jobs));

/** What we found in a column. */
export function findingText({ finding }: ImportColumn): string {
  const { code, kind } = finding;
  if (code === "looks_like") {
    return t("imports.found.looks_like", { kind: t(`imports.kind.${kind ?? "skip"}`) });
  }
  return t(`imports.found.${code}`, { count: finding.count ?? 0 });
}

/** What to do before Next works; null: nothing. */
export function problemText({ problem }: ImportPicture): string | null {
  if (problem === null) return null;
  const kind = t(`imports.kind.${problem.kind ?? "skip"}`);
  return t(`imports.problem.${problem.code}`, { kind });
}

/** Why the file didn't open. */
export function fileProblemText(problem: string): string {
  return (importFileProblems as readonly string[]).includes(problem)
    ? t(`imports.file.${problem as ImportFileProblem}`)
    : problem === "too_many_requests"
      ? t("imports.file.limited")
      : t("imports.file.failed");
}

const QUOTES_CELL: readonly ImportRowReason[] = [
  "bad_date",
  "future_date",
  "bad_amount",
  "bad_phone",
  "too_long",
  "does_not_add_up",
];

/** "No date", "“ask Dani” isn't a price", "Same as row 87". */
export function reasonText({ reason, text, sameAsRow }: ImportLeftOut): string {
  if (reason === "same_as_row") return t("imports.why.same_as_row", { row: sameAsRow ?? 0 });
  const key: TextKey = `imports.why.${reason}`;
  return QUOTES_CELL.includes(reason) ? t(key, { text: text ?? "" }) : t(key);
}

/** "6 with no date, 5 with no price": the reasons of the rows to fix, most rows first. */
export function reasonsText(rows: readonly ImportLeftOut[]): string {
  const counts = new Map<ImportRowReason, number>();
  for (const { reason } of rows) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([reason, rowsOfIt]) => t(`imports.count.${reason}`, { count: rowsOfIt }))
    .join(", ");
}

/** "Row 88", with the sheet when there are more. */
export const rowText = ({ sheet, row }: Pick<ImportLeftOut, "sheet" | "row">, sheets: number) =>
  sheets > 1 && sheet !== "" ? t("imports.rowOfSheet", { row, sheet }) : t("imports.row", { row });
