// Business setup step 2 as plain steps (B285): rows from the job types answer, every check at
// once, the changed fields, then the save in table order (edits, then new rows). The API decides.
import {
  type ApiClient,
  type ApiResult,
  addJobType,
  type Cents,
  editJobType,
  formatMoney,
  JOB_TYPE_NAME_MAX,
  type JobType,
  MAX_QUOTED_PRICE_CENTS,
} from "@jovi/shared";
import { type TextKey, t } from "../../i18n";
import { centsOfText } from "../ui";

type Api = Pick<ApiClient, "call">;

/** Step 2's page; step 1 goes here once done. */
export const SETUP_JOB_TYPES_PATH = "/setup/job-types";

/** A job type added here gets the pack's "Other" look and length: this page picks neither. */
const ADDED_ICON = "wrench";
const ADDED_MINUTES = 60;

export interface RowText {
  name: string;
  /** Dollars as typed; blank = no price. */
  min: string;
  max: string;
}

interface SavedJobType {
  id: string;
  name: string;
  priceMinCents: number | null;
  priceMaxCents: number | null;
}

export interface JobTypeRow {
  /** Stays the same for the row's life (React key, focus, lines). */
  key: string;
  typed: RowText;
  /** What the API holds; null until a new row is saved. */
  saved: SavedJobType | null;
  /** A new row's Idempotency-Key, made once, so a retry is answered once. */
  addKey: string;
}

export interface RowLines {
  name?: TextKey;
  price?: TextKey;
}

/** Lines by row key. */
export type Lines = Record<string, RowLines>;

const dollars = (cents: number | null) =>
  cents === null ? "" : formatMoney(cents as Cents, undefined, undefined, { trimZeroCents: true });

const savedOf = (jobType: JobType): SavedJobType => ({
  id: jobType.id,
  name: jobType.name,
  priceMinCents: jobType.priceMinCents,
  priceMaxCents: jobType.priceMaxCents,
});

/** One row per live job type, in the answered order, prices as dollars. */
export const rowsOf = (jobTypes: readonly JobType[]): JobTypeRow[] =>
  jobTypes.map((jobType) => ({
    key: jobType.id,
    typed: {
      name: jobType.name,
      min: dollars(jobType.priceMinCents),
      max: dollars(jobType.priceMaxCents),
    },
    saved: savedOf(jobType),
    addKey: "",
  }));

export const newRow = (newId: () => string): JobTypeRow => ({
  key: newId(),
  typed: { name: "", min: "", max: "" },
  saved: null,
  addKey: newId(),
});

const isBlank = (row: JobTypeRow) =>
  row.saved === null && Object.values(row.typed).every((value) => value.trim() === "");

function priceLine(typed: RowText): TextKey | undefined {
  const min = centsOfText(typed.min);
  const max = centsOfText(typed.max);
  if (min === undefined || max === undefined) return "setUpJobTypes.priceInvalid";
  if ((min ?? 0) > MAX_QUOTED_PRICE_CENTS || (max ?? 0) > MAX_QUOTED_PRICE_CENTS) {
    return "setUpJobTypes.priceTooHigh";
  }
  if (min !== null && max !== null && min > max) return "setUpJobTypes.minAboveMax";
  return undefined;
}

function rowLines(row: JobTypeRow): RowLines {
  const lines: RowLines = {};
  const name = row.typed.name.trim();
  if (name === "") lines.name = "setUpJobTypes.nameMissing";
  // UTF-16 length, as the API counts it.
  else if (name.length > JOB_TYPE_NAME_MAX) lines.name = "setUpJobTypes.nameTooLong";
  const price = priceLine(row.typed);
  if (price) lines.price = price;
  return lines;
}

/** Every row's lines at once; a new empty row is skipped. Empty means send. */
export function checkRows(rows: readonly JobTypeRow[]): Lines {
  const lines: Lines = {};
  for (const row of rows) {
    if (isBlank(row)) continue;
    const found = rowLines(row);
    if (found.name || found.price) lines[row.key] = found;
  }
  return lines;
}

/** A line's words (the price limit filled in). */
export const lineText = (key: TextKey): string =>
  t(key, { max: formatMoney(MAX_QUOTED_PRICE_CENTS as Cents) });

export interface Changes {
  name?: string;
  priceMinCents?: number | null;
  priceMaxCents?: number | null;
}

/** A checked row's fields that differ from what the API holds (all of them for a new row). */
export function changesOf(row: JobTypeRow): Changes {
  const name = row.typed.name.trim();
  const priceMinCents = centsOfText(row.typed.min) ?? null;
  const priceMaxCents = centsOfText(row.typed.max) ?? null;
  const { saved } = row;
  if (saved === null) return { name, priceMinCents, priceMaxCents };
  return {
    ...(name !== saved.name && { name }),
    ...(priceMinCents !== saved.priceMinCents && { priceMinCents }),
    ...(priceMaxCents !== saved.priceMaxCents && { priceMaxCents }),
  };
}

/** Rows to send, in save order: changed rows in table order, then new rows. */
export function saveOrder(rows: readonly JobTypeRow[]): JobTypeRow[] {
  const sendable = rows.filter((row) => !isBlank(row));
  const edits = sendable.filter(
    (row) => row.saved !== null && Object.keys(changesOf(row)).length > 0,
  );
  return [...edits, ...sendable.filter((row) => row.saved === null)];
}

export type SaveOutcome =
  | { kind: "done" }
  | { kind: "lines"; lines: Lines }
  | { kind: "error"; error: TextKey };

export interface SaveResult {
  outcome: SaveOutcome;
  /** Rows saved on this try, by key, with what the API now holds (a new id when jobs use it). */
  saved: Record<string, SavedJobType>;
}

/** A 400's field, as a line on the row; the API's checks match the page's, so this is rare. */
const FIELD_LINES: Record<string, RowLines> = {
  name: { name: "setUpJobTypes.nameTooLong" },
  priceMinCents: { price: "setUpJobTypes.minAboveMax" },
  priceMaxCents: { price: "setUpJobTypes.priceTooHigh" },
};

/** A 400's details as one row's lines; the first line per field wins. */
function fieldLines(details: readonly { path: string }[]): RowLines {
  const lines = details.map((detail) => FIELD_LINES[detail.path] ?? {});
  return {
    ...lines.find((line) => line.name),
    ...lines.find((line) => line.price),
  };
}

/** On purpose every other failure is the retry line: never show the server's reason. */
export function failureOf(
  answer: Extract<ApiResult<unknown>, { ok: false }>,
  key: string,
): SaveOutcome {
  const { code, details } = answer.error;
  if (code === "job_type_name_taken") {
    return { kind: "lines", lines: { [key]: { name: "setUpJobTypes.nameTaken" } } };
  }
  const row = answer.status === 400 ? fieldLines(details ?? []) : {};
  if (row.name || row.price) return { kind: "lines", lines: { [key]: row } };
  if (code === "job_types_full") return { kind: "error", error: "setUpJobTypes.full" };
  return { kind: "error", error: "setUpJobTypes.failed" };
}

function send(api: Api, businessId: string, row: JobTypeRow, changes: Changes) {
  if (row.saved !== null) {
    return api.call(editJobType, {
      params: { jobTypeId: row.saved.id },
      body: { businessId, ...changes },
    });
  }
  return api.call(addJobType, {
    body: {
      businessId,
      name: changes.name ?? "",
      icon: ADDED_ICON,
      durationMinutes: ADDED_MINUTES,
      priceMinCents: changes.priceMinCents ?? null,
      priceMaxCents: changes.priceMaxCents ?? null,
    },
    idempotencyKey: row.addKey,
  });
}

/**
 * "Continue": checks every row, then sends the changed ones one at a time and stops at the first
 * failure. Rows saved before it are in `saved`, so a retry sends only what is still unsaved.
 */
export async function saveJobTypes(
  api: Api,
  businessId: string,
  rows: readonly JobTypeRow[],
): Promise<SaveResult> {
  const lines = checkRows(rows);
  if (Object.keys(lines).length > 0) return { outcome: { kind: "lines", lines }, saved: {} };
  const saved: Record<string, SavedJobType> = {};
  for (const row of saveOrder(rows)) {
    const answer = await send(api, businessId, row, changesOf(row));
    if (!answer.ok) return { outcome: failureOf(answer, row.key), saved };
    saved[row.key] = savedOf(answer.value.jobType);
  }
  return { outcome: { kind: "done" }, saved };
}
