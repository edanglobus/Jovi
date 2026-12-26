// Setup step 2 as plain steps (B275, B322): check the form, then make the business, refresh the
// session so the token holds it and save its phone; or save what changed of one that is there; then
// the logo. The API decides every answer.
import {
  type ApiClient,
  type BusinessDetails,
  isBusinessName,
  isTimeZone,
  type MadeBusiness,
  makeBusiness,
  oneLine,
  type TradePackKey,
  toUsPhone,
  updateBusinessDetails,
} from "@jovi/shared";
import type { TextKey } from "../../i18n";
import { type SessionRefresher, withinLimit } from "../auth";
import { sendBusinessLogo } from "../ui";

type Api = Pick<ApiClient, "call">;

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
  if (oneLine(form.name) === "") lines.name = "setUp.nameMissing";
  else if (!isBusinessName(form.name)) lines.name = "setUp.nameTooLong";
  if (!toUsPhone(form.phone)) lines.phone = "setUp.phoneInvalid";
  return lines;
}

/** The browser's named time zone, or null (no zone, or an offset with no daylight saving). */
export function browserTimeZone(): string | null {
  const zone: string | undefined = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone && isTimeZone(zone) ? zone : null;
}

export type NewBusinessResult =
  | Exclude<MadeBusiness, { kind: "failed" }>
  /** `isMade`: the business is there, so its trade can't change any more. */
  | { kind: "failed"; error: TextKey; isMade: boolean };

/** `makeBusiness` of `@jovi/shared`, with the web's words. */
export async function saveNewBusiness(
  api: Api,
  refresher: SessionRefresher,
  input: { form: BusinessForm; id: string; trade: TradePackKey; timeZone: string | null },
): Promise<NewBusinessResult> {
  const { form, ...rest } = input;
  const made = await makeBusiness(api, () => refresher.refreshSession(), { ...form, ...rest });
  if (made.kind !== "failed") return made;
  const { code, isMade } = made;
  // On purpose every other error is the retry line: never show the server's reason.
  const error = code === "business_limit_reached" ? "setUp.limitReached" : "setUp.failed";
  return { kind: "failed", error, isMade };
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
