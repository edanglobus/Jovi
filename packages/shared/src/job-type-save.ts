// Saving a job type, the same in both apps (B475, B322, moved down from the web for B582): the add or edit,
// the share, and Stop offering. A lost answer and a type changed somewhere else are looked up again.
// It answers codes: each app has its own words.
import { mayHaveWorked } from "./auth";
import type { ApiClient, ApiResult } from "./contract/client";
import {
  addJobType,
  archiveJobType,
  editJobType,
  type JobType,
  setJobTypePercent,
} from "./contract/jobs";
import { oneLine } from "./control-characters";
import { fieldInputsOf, isSameFields } from "./job-type-questions";
import {
  type JobTypeLines,
  percentOfText,
  type SavedJobType,
  type TypedJobType,
} from "./job-type-rules";
import { centsOfText } from "./money";

/** An added job type gets the pack's "Other" look and length: no page picks them yet. */
export const ADDED_ICON = "wrench";
export const ADDED_MINUTES = 60;

/** Why a save failed. */
export type JobTypeFailure =
  | "network"
  | "saveFailed"
  | "full"
  | "firstTrySaved"
  | "changed"
  | "gone"
  | "shareUnsure"
  | "editSavedShareNot"
  | "editSavedShareUnsure"
  | "addSavedShareNot"
  | "addSavedShareUnsure";

type TypedFields = Pick<TypedJobType, "name" | "min" | "max" | "questions">;

const fieldsOf = (typed: TypedFields) => ({
  name: oneLine(typed.name),
  priceMinCents: centsOfText(typed.min) ?? null,
  priceMaxCents: centsOfText(typed.max) ?? null,
  ...(typed.questions && { fields: fieldInputsOf(typed.questions) }),
});
type Fields = ReturnType<typeof fieldsOf>;

/** Only what differs from the saved one. */
function changesOf(sent: Fields, saved: JobType): Partial<Fields> {
  const { name, priceMinCents, priceMaxCents, fields } = sent;
  return {
    // Cleaned on both sides: an old name with a tab, not touched, is not sent.
    ...(name !== oneLine(saved.name) && { name }),
    ...(priceMinCents !== saved.priceMinCents && { priceMinCents }),
    ...(priceMaxCents !== saved.priceMaxCents && { priceMaxCents }),
    ...(fields && !isSameFields(fields, saved.fields) && { fields }),
  };
}

/** An added type starts with no questions, so none is not sent. */
const addedOf = ({ fields, ...rest }: Fields) => ({
  ...rest,
  ...(fields && fields.length > 0 && { fields }),
});

/** Whether a checked name, prices and questions differ from the saved ones. */
export const isJobTypeChanged = (typed: TypedFields, saved: JobType): boolean =>
  Object.keys(changesOf(fieldsOf(typed), saved)).length > 0;

export type JobTypeSaveEnd =
  | { kind: "done" }
  | { kind: "lines"; lines: JobTypeLines }
  /** `isOver`: another Save can't help. */
  | { kind: "failed"; line: JobTypeFailure; isOver?: true };

/**
 * What may be saved though no answer said so. It is sent again even when it looks unchanged, as the
 * API may hold it and not `saved`. `edits`: the names, prices and questions of those tries.
 */
export type Unsure = { edits: readonly Fields[]; share: boolean };
export const NOTHING_UNSURE: Unsure = { edits: [], share: false };

/** `wrote`: something new is saved, also when a later step failed. */
export type JobTypeSaveResult = {
  end: JobTypeSaveEnd;
  saved: SavedJobType;
  unsure: Unsure;
  wrote: boolean;
};

type Refusal = Extract<ApiResult<unknown>, { ok: false }>;

/** No answer, or a 2xx that couldn't be read. A 5xx may be saved too, but the connection is fine. */
const isLost = (answer: Refusal): boolean => mayHaveWorked(answer) && (answer.status ?? 0) < 500;

const failedLine = (answer: Refusal) => (isLost(answer) ? "network" : "saveFailed");

function refusal(answer: Refusal): JobTypeSaveEnd {
  const { code } = answer.error;
  if (code === "job_type_name_taken") {
    return { kind: "lines", lines: { name: "nameTaken" } };
  }
  if (code === "job_types_full") return { kind: "failed", line: "full" };
  // The key answers one text only: another text means the first one is saved.
  if (code === "idempotency_key_reused") {
    return { kind: "failed", line: "firstTrySaved", isOver: true };
  }
  return { kind: "failed", line: failedLine(answer) };
}

type ReadAgain = () => Promise<readonly JobType[] | null>;

type SaveInput = {
  api: Pick<ApiClient, "call">;
  businessId: string;
  /** One per opened add panel, the same for every try. */
  addKey: string;
  saved: SavedJobType;
  /** From the last try. */
  unsure: Unsure;
  /** Checked: `linesOf` is empty. */
  typed: TypedJobType;
  /** The live job types read again; null when that failed. */
  readAgain: ReadAgain;
  /** Asked before a second call: a client that sends whoever is signed in now must pass it. */
  isSamePerson?: () => boolean;
};

/**
 * What a 404 on `key` means. The key stays the same when an edit makes a new version. Once the list
 * answered it is over: Save could only repeat the 404.
 */
async function lookAgain(
  key: string,
  readAgain: ReadAgain,
): Promise<{ live?: JobType; end: JobTypeSaveEnd }> {
  const list = await readAgain();
  if (!list) return { end: { kind: "failed", line: "saveFailed" } };
  const live = list.find((one) => one.key === key);
  return live
    ? { live, end: { kind: "failed", line: "changed", isOver: true } }
    : { end: { kind: "failed", line: "gone", isOver: true } };
}

/** The name, prices and questions: an add or an edit. No `end`: go on with the share. */
async function saveFields(
  input: SaveInput,
): Promise<Omit<JobTypeSaveResult, "end"> & { end?: JobTypeSaveEnd }> {
  const { api, businessId, addKey, saved, unsure, typed, readAgain } = input;
  const fields = fieldsOf(typed);
  const { jobType } = saved;
  if (!jobType) {
    const answer = await api.call(addJobType, {
      body: { businessId, ...addedOf(fields), icon: ADDED_ICON, durationMinutes: ADDED_MINUTES },
      idempotencyKey: addKey,
    });
    return answer.ok
      ? { saved: { jobType: answer.value.jobType, percent: null }, unsure, wrote: true }
      : { saved, unsure, wrote: false, end: refusal(answer) };
  }
  const changes = unsure.edits.length > 0 ? fields : changesOf(fields, jobType);
  if (Object.keys(changes).length === 0) return { saved, unsure, wrote: false };
  const answer = await api.call(editJobType, {
    params: { jobTypeId: jobType.id },
    body: { businessId, ...changes },
  });
  const sure = { ...unsure, edits: [] };
  // A new version (new id) keeps the percent.
  if (answer.ok) {
    return { saved: { ...saved, jobType: answer.value.jobType }, unsure: sure, wrote: true };
  }
  if (answer.status !== 404) {
    const now = mayHaveWorked(answer) ? { ...unsure, edits: [...unsure.edits, fields] } : unsure;
    return { saved, unsure: now, wrote: false, end: refusal(answer) };
  }
  // An edit whose answer was lost made a new version, so the old id is gone.
  const { live, end } = await lookAgain(jobType.key, readAgain);
  if (!live) return { saved, unsure, wrote: false, end };
  const isLive = (one: Fields) => Object.keys(changesOf(one, live)).length === 0;
  const found = { saved: { ...saved, jobType: live }, unsure: sure };
  if (isLive(fields)) return { ...found, wrote: true };
  // Our own earlier try made it: go on from there, once, as no try is left.
  const isSamePerson = input.isSamePerson?.() ?? true;
  if (isSamePerson && unsure.edits.some(isLive)) return saveFields({ ...input, ...found });
  return { saved, unsure, wrote: false, end };
}

/** Why the share isn't known to be saved. `before`: what this Save did save. */
function shareLine(before: "edit" | "add" | null, wasLost: boolean): JobTypeFailure {
  if (before) return `${before}SavedShare${wasLost ? "Unsure" : "Not"}`;
  return wasLost ? "shareUnsure" : "saveFailed";
}

/** Name and prices first, then the share on the id they answered. Sends what changed or is unsure. */
export async function saveJobType(input: SaveInput): Promise<JobTypeSaveResult> {
  const { end, ...first } = await saveFields(input);
  if (end) return { ...first, end };
  const { unsure } = first;
  const { jobType, percent } = first.saved;
  const { typed } = input;
  const techPercent = typed.isOwnShare ? (percentOfText(typed.percent) ?? null) : null;
  // Not read (or not theirs to see): never sent, it could wipe an own share.
  if (!jobType || percent === undefined || (techPercent === percent && !unsure.share)) {
    return { ...first, end: { kind: "done" } };
  }
  const before = first.wrote ? (input.saved.jobType ? "edit" : "add") : null;
  if (input.isSamePerson?.() === false) {
    return { ...first, end: { kind: "failed", line: shareLine(before, false) } };
  }
  const answer = await input.api.call(setJobTypePercent, {
    params: { jobTypeId: jobType.id },
    body: { businessId: input.businessId, techPercent },
  });
  if (answer.ok) {
    const saved = { jobType, percent: techPercent };
    return { saved, unsure: { ...unsure, share: false }, wrote: true, end: { kind: "done" } };
  }
  const failed = { ...first, unsure: { ...unsure, share: unsure.share || mayHaveWorked(answer) } };
  if (answer.status === 404 && !first.wrote) {
    return { ...failed, end: (await lookAgain(jobType.key, input.readAgain)).end };
  }
  return { ...failed, end: { kind: "failed", line: shareLine(before, isLost(answer)) } };
}

/** "changed": someone made a new version of it. Else why it failed. */
export async function stopOffering(
  api: SaveInput["api"],
  businessId: string,
  { id, key }: JobType,
  readAgain: ReadAgain,
): Promise<"stopped" | "changed" | "network" | "saveFailed"> {
  const answer = await api.call(archiveJobType, {
    params: { jobTypeId: id },
    body: { businessId },
  });
  if (answer.ok) return "stopped";
  if (answer.status !== 404) return failedLine(answer);
  const list = await readAgain();
  if (!list) return "saveFailed";
  return list.some((one) => one.key === key) ? "changed" : "stopped";
}
