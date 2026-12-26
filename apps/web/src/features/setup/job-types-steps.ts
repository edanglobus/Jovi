// Setup step 3 as plain steps (B285, B322): a row with a tick per job type, every check at once, and
// Continue's save. The checks and the calls are shared, the same as in Settings. The API decides.
import {
  type ApiClient,
  isJobTypeChanged,
  type JobType,
  type JobTypeLines,
  type JobTypeSaveResult,
  NOTHING_UNSURE,
  nameLine,
  oneLine,
  priceLine,
  priceText,
  saveJobType,
  stopOffering,
  type Unsure,
} from "@jovi/shared";
import type { TextKey } from "../../i18n";
import { FAILURE_WORDS } from "../ui";

export interface RowText {
  name: string;
  /** Dollars as typed; blank = no price. */
  min: string;
  max: string;
}

export interface JobTypeRow {
  /** Stays the same for the row's life (React key, focus, lines). */
  key: string;
  typed: RowText;
  isTicked: boolean;
  /** Added here, so its name can be typed. */
  isOwn: boolean;
  /** What the API holds; null until an added row is saved. */
  saved: JobType | null;
  unsure: Unsure;
  /** An added row's Idempotency-Key, made once, so a retry is answered once. */
  addKey: string;
  /** The name of an add that got no clear answer: the API may hold it. */
  triedName: string | null;
}

/** Lines by row key. */
export type Lines = Record<string, JobTypeLines>;

const rowOf = (jobType: JobType): JobTypeRow => ({
  key: jobType.id,
  typed: {
    name: jobType.name,
    min: priceText(jobType.priceMinCents),
    max: priceText(jobType.priceMaxCents),
  },
  isTicked: true,
  isOwn: false,
  saved: jobType,
  unsure: NOTHING_UNSURE,
  addKey: "",
  triedName: null,
});

/** One ticked row per live job type, in the answered order. */
export const rowsOf = (jobTypes: readonly JobType[]): JobTypeRow[] => jobTypes.map(rowOf);

export const newRow = (newId: () => string): JobTypeRow => ({
  key: newId(),
  typed: { name: "", min: "", max: "" },
  isTicked: true,
  isOwn: true,
  saved: null,
  unsure: NOTHING_UNSURE,
  addKey: newId(),
  triedName: null,
});

const isBlank = (row: JobTypeRow) =>
  row.saved === null && Object.values(row.typed).every((value) => oneLine(value) === "");

/** Ticked with a name: what New job will offer. */
export const isOffered = (row: JobTypeRow) => row.isTicked && oneLine(row.typed.name) !== "";

/** Every ticked row's lines at once; an added empty row is skipped. Empty means send. */
export function checkRows(rows: readonly JobTypeRow[]): Lines {
  const lines: Lines = {};
  for (const row of rows) {
    if (!row.isTicked || isBlank(row)) continue;
    const name = nameLine(row.typed.name);
    const price = priceLine(row.typed);
    if (name || price) lines[row.key] = { ...(name && { name }), ...(price && { price }) };
  }
  return lines;
}

const isWanted = (row: JobTypeRow) => row.isTicked && !isBlank(row);

/**
 * Rows to send, in order: changed ones, added ones, then the ones to stop offering, so a failure takes
 * nothing away. Those are unticked ones, and unticked or emptied adds the API may hold.
 */
export function saveOrder(rows: readonly JobTypeRow[]): JobTypeRow[] {
  const ticked = rows.filter(isWanted);
  return [
    ...ticked.filter(
      ({ saved, typed, unsure }) =>
        saved !== null && (unsure.edits.length > 0 || isJobTypeChanged(typed, saved)),
    ),
    ...ticked.filter((row) => row.saved === null),
    ...rows.filter((row) => !isWanted(row) && (row.saved ?? row.triedName) !== null),
  ];
}

/** The row over a newer saved one: what the owner typed stays, the rest follows. */
function onNewer(row: JobTypeRow, saved: JobType): JobTypeRow {
  const before = row.saved;
  const follow = (typed: string, field: "priceMinCents" | "priceMaxCents") =>
    before && typed === priceText(before[field]) ? priceText(saved[field]) : typed;
  return {
    ...row,
    typed: {
      name: row.isOwn ? row.typed.name : saved.name,
      min: follow(row.typed.min, "priceMinCents"),
      max: follow(row.typed.max, "priceMaxCents"),
    },
    saved,
    unsure: NOTHING_UNSURE,
    triedName: null,
  };
}

/** The live list read again, with what was typed on the ones still there and the rows not added yet. */
export function onNewList(rows: readonly JobTypeRow[], jobTypes: readonly JobType[]): JobTypeRow[] {
  const isFor = (row: JobTypeRow, live: JobType) =>
    // The key stays when an edit makes a new version. A tried name: our own add did land.
    row.saved ? row.saved.key === live.key : row.triedName === live.name;
  const found = jobTypes.map((live) => {
    const row = rows.find((one) => isFor(one, live));
    return row ? onNewer(row, live) : rowOf(live);
  });
  const keys = new Set(found.map((row) => row.key));
  return [...found, ...rows.filter((row) => row.saved === null && !keys.has(row.key))];
}

export type SaveOutcome =
  | { kind: "done" }
  | { kind: "lines"; lines: Lines }
  | { kind: "failed"; error: TextKey };

export interface SaveInput {
  api: Pick<ApiClient, "call">;
  businessId: string;
  rows: readonly JobTypeRow[];
  /** The live job types read again; null when that failed. */
  readJobTypes: () => Promise<readonly JobType[] | null>;
}

/** What stopped at one row. "changed": it is not what this page read any more. */
type RowEnd = { kind: "saved" } | { kind: "changed" } | Exclude<SaveOutcome, { kind: "done" }>;

/** The row after its save. */
const after = (row: JobTypeRow, { end, saved, unsure }: JobTypeSaveResult): JobTypeRow => ({
  ...row,
  saved: saved.jobType,
  unsure,
  // The key keeps the first text the API got.
  triedName: end.kind === "failed" ? (row.triedName ?? oneLine(row.typed.name)) : row.triedName,
});

/**
 * Continue: checks every row, then sends one at a time in `saveOrder` and stops at the first failure.
 * `rows` is what to show after it, so a retry sends only the rest.
 */
export async function saveJobTypes(
  input: SaveInput,
): Promise<{ rows: JobTypeRow[]; outcome: SaveOutcome }> {
  const { api, businessId, readJobTypes } = input;
  let rows = [...input.rows];
  const lines = checkRows(rows);
  if (Object.keys(lines).length > 0) return { rows, outcome: { kind: "lines", lines } };
  if (!rows.some(isOffered)) {
    return { rows, outcome: { kind: "failed", error: "setUpJobTypes.none" } };
  }

  const archive = async (row: JobTypeRow, saved: JobType): Promise<RowEnd> => {
    const end = await stopOffering(api, businessId, saved, readJobTypes);
    if (end === "changed") return { kind: "changed" };
    if (end !== "stopped") return { kind: "failed", error: FAILURE_WORDS[end] };
    rows = rows.filter((one) => one.key !== row.key);
    return { kind: "saved" };
  };
  /** Drops an added row that got no clear answer: archives it if it did land. */
  const dropTried = async (row: JobTypeRow): Promise<RowEnd> => {
    const live = await readJobTypes();
    if (!live) return { kind: "failed", error: "settings.saveFailed" };
    // Another row's job type can have that name.
    const others = new Set(rows.map((one) => one.saved?.key));
    const landed = live.find((one) => one.name === row.triedName && !others.has(one.key));
    if (landed) return archive(row, landed);
    rows = rows.filter((one) => one.key !== row.key);
    return { kind: "saved" };
  };
  const drop = (row: JobTypeRow) => (row.saved ? archive(row, row.saved) : dropTried(row));
  const send = async (row: JobTypeRow): Promise<RowEnd> => {
    const result = await saveJobType({
      api,
      businessId,
      addKey: row.addKey,
      // No share is read here, so none is sent.
      saved: { jobType: row.saved, percent: undefined },
      unsure: row.unsure,
      typed: { ...row.typed, isOwnShare: false, percent: "" },
      readAgain: readJobTypes,
    });
    rows = rows.map((one) => (one.key === row.key ? after(row, result) : one));
    const { end } = result;
    if (end.kind === "done") return { kind: "saved" };
    if (end.kind === "lines") return { kind: "lines", lines: { [row.key]: end.lines } };
    return end.isOver ? { kind: "changed" } : { kind: "failed", error: FAILURE_WORDS[end.line] };
  };

  for (const row of saveOrder(rows)) {
    const end = await (isWanted(row) ? send(row) : drop(row));
    if (end.kind === "saved") continue;
    if (end.kind !== "changed") return { rows, outcome: end };
    const live = await readJobTypes();
    if (live) rows = onNewList(rows, live);
    const error = live ? "setUpJobTypes.changed" : "settings.saveFailed";
    return { rows, outcome: { kind: "failed", error } };
  }
  return { rows, outcome: { kind: "done" } };
}
