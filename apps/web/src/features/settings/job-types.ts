// Settings, Job types (B475) in words and plain steps: what a row says, the checks of the panel, and
// the save. The share is money: "Business default" only when the API said there is no own share.
import {
  type ApiClient,
  addJobType,
  archiveJobType,
  centsOfText,
  editJobType,
  type JobType,
  type JobTypePercent,
  setJobTypePercent,
} from "@jovi/shared";
import { type TextKey, t } from "../../i18n";
import {
  ADDED_ICON,
  ADDED_MINUTES,
  nameLine,
  percentOfText,
  percentText,
  priceLine,
  priceRangeText,
  priceText,
} from "../ui";

/** "$120 to $250", "From $120", "Up to $250", "$120", or null for no price. */
export function usualPrice({ priceMinCents: min, priceMaxCents: max }: JobType): string | null {
  if (min === null && max === null) return null;
  if (max === null) return t("settings.jobTypes.priceFrom", { price: priceText(min) });
  if (min === null) return t("settings.jobTypes.priceUpTo", { price: priceText(max) });
  return min === max ? priceText(min) : priceRangeText(min, max);
}

/** `percent` of the default is undefined while only that number is missing. */
export type Share =
  | { kind: "own"; percent: number }
  | { kind: "default"; percent: number | undefined }
  | { kind: "loading" }
  | { kind: "failed" };

/** A type with no line in `percents` (a failed read, or a newer list) is never the default. */
export function shareOfType(
  id: string,
  percents: readonly JobTypePercent[] | undefined,
  isReading: boolean,
  defaultPercent: number | undefined,
): Share {
  const line = percents?.find((one) => one.jobTypeId === id);
  if (!line) return { kind: isReading ? "loading" : "failed" };
  return line.techPercent === null
    ? { kind: "default", percent: defaultPercent }
    : { kind: "own", percent: line.techPercent };
}

/** A row's share as a big and a small line. */
export function shareText(share: Share): { top: string; bottom?: string } {
  if (share.kind === "loading") return { top: t("settings.jobTypes.shareLoading") };
  if (share.kind === "failed") return { top: t("settings.jobTypes.shareFailed") };
  const kind = t(`settings.jobTypes.${share.kind}`);
  if (share.percent === undefined) return { top: kind };
  return { top: t("settings.jobTypes.percent", { percent: share.percent }), bottom: kind };
}

/** The same on one line, for a card with no column title. */
export function cardShareText(share: Share): string {
  const { top, bottom } = shareText(share);
  return bottom === undefined
    ? t("settings.jobTypes.cardShareOnly", { kind: top })
    : t("settings.jobTypes.cardShare", { share: top, kind: bottom });
}

export type Typed = {
  name: string;
  min: string;
  max: string;
  isOwnShare: boolean;
  percent: string;
};

/** What the API holds: null until an added type is saved; `percent` undefined until it is read. */
export type Saved = { jobType: JobType | null; percent: number | null | undefined };

export const typedOf = ({ jobType, percent }: Saved): Typed => ({
  name: jobType?.name ?? "",
  min: priceText(jobType?.priceMinCents ?? null),
  max: priceText(jobType?.priceMaxCents ?? null),
  isOwnShare: typeof percent === "number",
  percent: percentText(percent ?? null),
});

export type Lines = Partial<Record<"name" | "price" | "percent", TextKey>>;

/** The lines under the fields. Empty means send. */
export function linesOf(typed: Typed): Lines {
  const name = nameLine(typed.name);
  const price = priceLine(typed);
  const isPercentWrong = typed.isOwnShare && typeof percentOfText(typed.percent) !== "number";
  return {
    ...(name && { name }),
    ...(price && { price }),
    ...(isPercentWrong && { percent: "settings.jobTypes.percentWrong" as const }),
  };
}

const fieldsOf = (typed: Typed) => ({
  name: typed.name.trim(),
  priceMinCents: centsOfText(typed.min) ?? null,
  priceMaxCents: centsOfText(typed.max) ?? null,
});
type Fields = ReturnType<typeof fieldsOf>;

/** Only what differs from the saved one. */
function changesOf(fields: Fields, saved: JobType): Partial<Fields> {
  const { name, priceMinCents, priceMaxCents } = fields;
  return {
    ...(name !== saved.name && { name }),
    ...(priceMinCents !== saved.priceMinCents && { priceMinCents }),
    ...(priceMaxCents !== saved.priceMaxCents && { priceMaxCents }),
  };
}

export type SaveEnd =
  | { kind: "done" }
  | { kind: "lines"; lines: Lines }
  /** `isOver`: another Save can't help. */
  | { kind: "failed"; line: TextKey; isOver?: true };

/**
 * What may be saved though no answer said so. It is sent again even when it looks unchanged, as the
 * API may hold it and not `saved`. `edits`: the names and prices of those tries.
 */
export type Unsure = { edits: readonly Fields[]; share: boolean };
export const NOTHING_UNSURE: Unsure = { edits: [], share: false };

/** `wrote`: something new is saved, also when a later step failed. */
export type SaveResult = { end: SaveEnd; saved: Saved; unsure: Unsure; wrote: boolean };

type Refusal = { status?: number; error: { code: string } };

/** No status, or a 2xx that couldn't be read. */
const isLost = ({ status }: Refusal): boolean => status === undefined || status < 400;
/** Only a 4xx says for sure that nothing was saved: a gateway can give up after the API saved. */
const mayBeSaved = (answer: Refusal): boolean => isLost(answer) || Number(answer.status) >= 500;

const failedLine = (answer: Refusal): TextKey =>
  isLost(answer) ? "settings.network" : "settings.saveFailed";

function refusal(answer: Refusal): SaveEnd {
  const { code } = answer.error;
  if (code === "job_type_name_taken") {
    return { kind: "lines", lines: { name: "jobType.nameTaken" } };
  }
  if (code === "job_types_full") return { kind: "failed", line: "jobType.full" };
  // The key answers one text only: another text means the first one is saved.
  if (code === "idempotency_key_reused") {
    return { kind: "failed", line: "settings.jobTypes.firstTrySaved", isOver: true };
  }
  return { kind: "failed", line: failedLine(answer) };
}

type ReadAgain = () => Promise<readonly JobType[] | null>;

type SaveInput = {
  api: Pick<ApiClient, "call">;
  businessId: string;
  /** One per opened add panel, the same for every try. */
  addKey: string;
  saved: Saved;
  /** From the last try. */
  unsure: Unsure;
  /** Checked: `linesOf` is empty. */
  typed: Typed;
  /** The live job types read again; null when that failed. */
  readAgain: ReadAgain;
};

/**
 * What a 404 on `key` means. The key stays the same when an edit makes a new version. Once the list
 * answered it is over: Save could only repeat the 404.
 */
async function lookAgain(
  key: string,
  readAgain: ReadAgain,
): Promise<{ live?: JobType; end: SaveEnd }> {
  const list = await readAgain();
  if (!list) return { end: { kind: "failed", line: "settings.saveFailed" } };
  const live = list.find((one) => one.key === key);
  return live
    ? { live, end: { kind: "failed", line: "settings.jobTypes.changed", isOver: true } }
    : { end: { kind: "failed", line: "settings.jobTypes.gone", isOver: true } };
}

/** The name and prices: an add or an edit. No `end`: go on with the share. */
async function saveFields(input: SaveInput): Promise<Omit<SaveResult, "end"> & { end?: SaveEnd }> {
  const { api, businessId, addKey, saved, unsure, typed, readAgain } = input;
  const fields = fieldsOf(typed);
  const { jobType } = saved;
  if (!jobType) {
    const answer = await api.call(addJobType, {
      body: { businessId, ...fields, icon: ADDED_ICON, durationMinutes: ADDED_MINUTES },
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
    const now = mayBeSaved(answer) ? { ...unsure, edits: [...unsure.edits, fields] } : unsure;
    return { saved, unsure: now, wrote: false, end: refusal(answer) };
  }
  // An edit whose answer was lost made a new version, so the old id is gone.
  const { live, end } = await lookAgain(jobType.key, readAgain);
  if (!live) return { saved, unsure, wrote: false, end };
  const isLive = (one: Fields) => Object.keys(changesOf(one, live)).length === 0;
  const found = { saved: { ...saved, jobType: live }, unsure: sure };
  if (isLive(fields)) return { ...found, wrote: true };
  // Our own earlier try made it: go on from there, once, as no try is left.
  if (unsure.edits.some(isLive)) return saveFields({ ...input, ...found });
  return { saved, unsure, wrote: false, end };
}

/** Why the share isn't known to be saved. `before`: what this Save did save. */
function shareLine(before: "edit" | "add" | null, wasLost: boolean): TextKey {
  if (before) return `settings.jobTypes.${before}SavedShare${wasLost ? "Unsure" : "Not"}`;
  return wasLost ? "settings.jobTypes.shareUnsure" : "settings.saveFailed";
}

/** Name and prices first, then the share on the id they answered. Sends what changed or is unsure. */
export async function saveJobType(input: SaveInput): Promise<SaveResult> {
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
  const answer = await input.api.call(setJobTypePercent, {
    params: { jobTypeId: jobType.id },
    body: { businessId: input.businessId, techPercent },
  });
  if (answer.ok) {
    const saved = { jobType, percent: techPercent };
    return { saved, unsure: { ...unsure, share: false }, wrote: true, end: { kind: "done" } };
  }
  const failed = { ...first, unsure: { ...unsure, share: unsure.share || mayBeSaved(answer) } };
  if (answer.status === 404 && !first.wrote) {
    return { ...failed, end: (await lookAgain(jobType.key, input.readAgain)).end };
  }
  const before = input.saved.jobType ? "edit" : "add";
  return {
    ...failed,
    end: { kind: "failed", line: shareLine(first.wrote ? before : null, isLost(answer)) },
  };
}

/** "changed": someone made a new version of it. Else the line that says why it failed. */
export async function stopOffering(
  api: SaveInput["api"],
  businessId: string,
  { id, key }: JobType,
  readAgain: ReadAgain,
): Promise<"stopped" | "changed" | TextKey> {
  const answer = await api.call(archiveJobType, {
    params: { jobTypeId: id },
    body: { businessId },
  });
  if (answer.ok) return "stopped";
  if (answer.status !== 404) return failedLine(answer);
  const list = await readAgain();
  if (!list) return "settings.saveFailed";
  return list.some((one) => one.key === key) ? "changed" : "stopped";
}
