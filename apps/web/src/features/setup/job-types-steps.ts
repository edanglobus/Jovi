// Business setup step 2 as plain steps (B285): rows from the job types answer, every check at
// once, the changed fields, then the save in table order (edits, then new rows). The API decides.
// B300: the owner's Tech share column, sent after the edits and new rows, on each row's current id.
import {
  type ApiClient,
  type ApiResult,
  addJobType,
  type Cents,
  editJobType,
  formatMoney,
  JOB_TYPE_NAME_MAX,
  type JobType,
  type JobTypePercent,
  MAX_QUOTED_PRICE_CENTS,
  setJobTypePercent,
} from "@jovi/shared";
import { type TextKey, t } from "../../i18n";
import { centsOfText } from "../ui";

type Api = Pick<ApiClient, "call">;

/** A job type added here gets the pack's "Other" look and length: this page picks neither. */
const ADDED_ICON = "wrench";
const ADDED_MINUTES = 60;

export interface RowText {
  name: string;
  /** Dollars as typed; blank = no price. */
  min: string;
  max: string;
  /** Tech share as typed (`40` or `40%`); blank = not set. */
  share: string;
}

interface SavedJobType {
  id: string;
  name: string;
  priceMinCents: number | null;
  priceMaxCents: number | null;
  /** The job type's tech percent the API holds (B298); null = not set or not read. */
  techPercent: number | null;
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
  share?: TextKey;
}

/** Lines by row key. */
export type Lines = Record<string, RowLines>;

const dollars = (cents: number | null) =>
  cents === null ? "" : formatMoney(cents as Cents, undefined, undefined, { trimZeroCents: true });

const savedOf = (jobType: JobType, techPercent: number | null): SavedJobType => ({
  id: jobType.id,
  name: jobType.name,
  priceMinCents: jobType.priceMinCents,
  priceMaxCents: jobType.priceMaxCents,
  techPercent,
});

const PERCENT_MAX = 100;

/** `40` or `40%` (spaces trimmed) is 40; blank is null; anything else undefined (not a percent). */
export function percentOfText(text: string): number | null | undefined {
  const trimmed = text.trim().replace(/\s*%$/, "");
  if (trimmed === "") return text.trim() === "" ? null : undefined;
  if (!/^\d{1,3}$/.test(trimmed)) return undefined;
  const percent = Number(trimmed);
  return percent <= PERCENT_MAX ? percent : undefined;
}

/** A saved percent as the box shows it. */
export const percentText = (percent: number | null) => (percent === null ? "" : `${percent}%`);

/**
 * One row per live job type, in the answered order, prices as dollars. `percents` (owner only)
 * fill the Tech share boxes, matched by job type id.
 */
export function rowsOf(
  jobTypes: readonly JobType[],
  percents: readonly JobTypePercent[] = [],
): JobTypeRow[] {
  const byId = new Map(percents.map((each) => [each.jobTypeId, each.techPercent]));
  return jobTypes.map((jobType) => {
    const techPercent = byId.get(jobType.id) ?? null;
    return {
      key: jobType.id,
      typed: {
        name: jobType.name,
        min: dollars(jobType.priceMinCents),
        max: dollars(jobType.priceMaxCents),
        share: percentText(techPercent),
      },
      saved: savedOf(jobType, techPercent),
      addKey: "",
    };
  });
}

export const newRow = (newId: () => string): JobTypeRow => ({
  key: newId(),
  typed: { name: "", min: "", max: "", share: "" },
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
  if (percentOfText(row.typed.share) === undefined) lines.share = "setUpJobTypes.shareInvalid";
  return lines;
}

/** Every row's lines at once; a new empty row is skipped. Empty means send. */
export function checkRows(rows: readonly JobTypeRow[]): Lines {
  const lines: Lines = {};
  for (const row of rows) {
    if (isBlank(row)) continue;
    const found = rowLines(row);
    if (found.name || found.price || found.share) lines[row.key] = found;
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
  techPercent: { share: "setUpJobTypes.shareInvalid" },
};

/** A 400's details as one row's lines; the first line per field wins. */
function fieldLines(details: readonly { path: string }[]): RowLines {
  const lines = details.map((detail) => FIELD_LINES[detail.path] ?? {});
  return {
    ...lines.find((line) => line.name),
    ...lines.find((line) => line.price),
    ...lines.find((line) => line.share),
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
  if (row.name || row.price || row.share) return { kind: "lines", lines: { [key]: row } };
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
    // A new version keeps the percent (B298 copies it); a new job type has none.
    saved[row.key] = savedOf(answer.value.jobType, row.saved?.techPercent ?? null);
  }
  // B300: percents last, in table order, on the id the edit or add answered.
  for (const row of rows) {
    const current = saved[row.key] ?? row.saved;
    const techPercent = percentOfText(row.typed.share);
    if (current === null || techPercent === undefined || techPercent === current.techPercent) {
      continue;
    }
    const answer = await api.call(setJobTypePercent, {
      params: { jobTypeId: current.id },
      body: { businessId, techPercent },
    });
    if (!answer.ok) return { outcome: failureOf(answer, row.key), saved };
    saved[row.key] = { ...current, techPercent: answer.value.percent.techPercent };
  }
  return { outcome: { kind: "done" }, saved };
}
