// Business setup step 1 as plain steps (B275): check the form, then make the business, refresh
// the session so the token holds it, then save its phone. The API decides every answer.
import {
  type ApiClient,
  createBusiness,
  DEFAULT_TECH_PERCENT,
  isTimeZone,
  toUsPhone,
  updateBusinessDetails,
} from "@jovi/shared";
import type { TextKey } from "../../i18n";
import type { SessionRefresher } from "../auth";

type Api = Pick<ApiClient, "call">;

/** The one trade pack there is (V0: locksmiths). */
const TRADE_PACK = "locksmith";
const NAME_MAX = 80;

export interface SetUpForm {
  name: string;
  /** The business phone as typed (US). */
  phone: string;
}

export type SetUpLines = Partial<Record<keyof SetUpForm, TextKey>>;

/** Every field line at once. Empty means send. */
export function checkSetUp(form: SetUpForm): SetUpLines {
  const lines: SetUpLines = {};
  const name = form.name.trim();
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

export type SaveResult =
  | { kind: "done" }
  | { kind: "lines"; lines: SetUpLines }
  | { kind: "error"; error: TextKey };

const failed: SaveResult = { kind: "error", error: "setUp.failed" };

/**
 * "Continue". `id` is made once per page visit, so a retry after a failed phone save sends the
 * same business again (the API answers the saved one) and then the phone again.
 */
export async function saveSetUp(
  api: Api,
  refresher: SessionRefresher,
  input: { form: SetUpForm; id: string; timeZone: string | null },
): Promise<SaveResult> {
  const lines = checkSetUp(input.form);
  if (Object.keys(lines).length > 0) return { kind: "lines", lines };
  const phone = toUsPhone(input.form.phone);
  if (input.timeZone === null || phone === null) return failed;
  const created = await api.call(createBusiness, {
    body: {
      id: input.id,
      name: input.form.name.trim(),
      timeZone: input.timeZone,
      tradePack: TRADE_PACK,
      defaultTechPercent: DEFAULT_TECH_PERCENT,
    },
  });
  if (!created.ok) {
    // On purpose every other error is the retry line: never show the server's reason.
    return created.error.code === "business_limit_reached"
      ? { kind: "error", error: "setUp.limitReached" }
      : failed;
  }
  // The token must hold the business before PATCH (`business.manage` is read from it).
  if (!(await refresher.refreshSession())) return failed;
  const saved = await api.call(updateBusinessDetails, {
    params: { businessId: input.id },
    body: { phone },
  });
  return saved.ok ? { kind: "done" } : failed;
}

/** Step 2's page; step 1 goes here once done. */
export const SETUP_JOB_TYPES_PATH = "/setup/job-types";

/** Setup step 3 (B290): invite the first technician, a bare page after step 2. */
export const SETUP_INVITE_PATH = "/setup/invite";
