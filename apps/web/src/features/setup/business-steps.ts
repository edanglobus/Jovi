// Setup step 2 as plain steps (B275, B322): check the form, then make the business, refresh the
// session so the token holds it and save its phone; or save what changed of one that is there; then
// the logo. The API decides every answer.
import {
  type ApiClient,
  type BusinessDetails,
  createBusiness,
  DEFAULT_TECH_PERCENT,
  isTimeZone,
  type JobType,
  oneLine,
  type TradePackKey,
  toUsPhone,
  tradePackKeys,
  tradePacks,
  updateBusinessDetails,
} from "@jovi/shared";
import type { TextKey } from "../../i18n";
import { type SessionRefresher, withinLimit } from "../auth";
import { sendBusinessLogo } from "../ui";

type Api = Pick<ApiClient, "call">;

const NAME_MAX = 80;
/** A logo never holds the step longer than this. */
const LOGO_LIMIT_MS = 20 * 1000;

export interface BusinessForm {
  name: string;
  /** The business phone as typed (US). */
  phone: string;
}

export type BusinessLines = Partial<Record<keyof BusinessForm, TextKey>>;

/** Every field line at once. Empty means send. */
export function checkBusiness(form: BusinessForm): BusinessLines {
  const lines: BusinessLines = {};
  const name = oneLine(form.name);
  if (name === "") lines.name = "setUp.nameMissing";
  else if ([...name].length > NAME_MAX) lines.name = "setUp.nameTooLong";
  if (!toUsPhone(form.phone)) lines.phone = "setUp.phoneInvalid";
  return lines;
}

/** The browser's named time zone, or null (no zone, or an offset with no daylight saving). */
export function browserTimeZone(): string | null {
  const zone: string | undefined = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone && isTimeZone(zone) ? zone : null;
}

/** The pack these job types came from, or null when none has just these. */
function packOf(jobTypes: readonly JobType[]): TradePackKey | null {
  const has = new Set(jobTypes.map((one) => one.key));
  const isThis = (pack: TradePackKey) =>
    tradePacks[pack].jobTypes.length === has.size &&
    tradePacks[pack].jobTypes.every((one) => has.has(one.key));
  return tradePackKeys.find(isThis) ?? null;
}

export type NewBusinessResult =
  /** `savedPack`: an earlier try saved this other trade, and the API keeps the first. */
  | { kind: "done"; savedPack: TradePackKey | null }
  /** `isMade`: the business is there, so its trade can't change any more. */
  | { kind: "failed"; error: TextKey; isMade: boolean }
  /** The id is someone else's: the next try needs a new one. */
  | { kind: "id_taken" };

const failed = (isMade: boolean): NewBusinessResult => ({
  kind: "failed",
  error: "setUp.failed",
  isMade,
});

/**
 * Makes the business of a checked form. A retry sends the same `id`: the API answers the saved one,
 * so there is never a second.
 */
export async function saveNewBusiness(
  api: Api,
  refresher: SessionRefresher,
  input: { form: BusinessForm; id: string; trade: TradePackKey; timeZone: string | null },
): Promise<NewBusinessResult> {
  const name = oneLine(input.form.name);
  const phone = toUsPhone(input.form.phone);
  if (input.timeZone === null || phone === null) return failed(false);
  const created = await api.call(createBusiness, {
    body: {
      id: input.id,
      name,
      timeZone: input.timeZone,
      tradePack: input.trade,
      defaultTechPercent: DEFAULT_TECH_PERCENT,
    },
  });
  if (!created.ok) {
    const { code } = created.error;
    if (code === "business_id_taken") return { kind: "id_taken" };
    // On purpose every other error is the retry line: never show the server's reason.
    return code === "business_limit_reached"
      ? { kind: "failed", error: "setUp.limitReached", isMade: false }
      : failed(false);
  }
  // The token must hold the business before PATCH (`business.manage` is read from it).
  if (!(await refresher.refreshSession())) return failed(true);
  const isRenamed = created.value.business.name !== name;
  const saved = await api.call(updateBusinessDetails, {
    params: { businessId: input.id },
    body: { ...(isRenamed && { name }), phone },
  });
  if (!saved.ok) return failed(true);
  const pack = packOf(created.value.jobTypes);
  return { kind: "done", savedPack: pack === input.trade ? null : pack };
}

/**
 * Saves only the changed fields of a checked form. `isUnsure`: an earlier try may have saved
 * something else, so both go. True when all is saved.
 */
export async function saveBusinessChanges(
  api: Api,
  saved: BusinessDetails,
  form: BusinessForm,
  isUnsure: boolean,
): Promise<boolean> {
  const name = oneLine(form.name);
  const phone = toUsPhone(form.phone);
  const changes = {
    ...((isUnsure || name !== saved.name) && { name }),
    ...((isUnsure || phone !== saved.phone) && { phone }),
  };
  if (Object.keys(changes).length === 0) return true;
  const answer = await api.call(updateBusinessDetails, {
    params: { businessId: saved.id },
    body: changes,
  });
  return answer.ok;
}

/** "unsure": the last call got no answer, so the API may have saved it. */
export type LogoEnd = "saved" | "missing" | "unsure";

/** Sends a picked logo. One that takes too long before its last call is never finished. */
export async function sendLogoInTime(businessId: string, file: File): Promise<LogoEnd> {
  const stop = new AbortController();
  let isFinishing = false;
  const onFinish = () => {
    isFinishing = true;
  };
  const sent = sendBusinessLogo(businessId, file, { signal: stop.signal, onFinish });
  try {
    const end = await withinLimit(sent, LOGO_LIMIT_MS);
    if (end.kind === "saved") return "saved";
    return end.kind === "failed" && end.isUnsure ? "unsure" : "missing";
  } catch {
    stop.abort();
    return isFinishing ? "unsure" : "missing";
  }
}
