// Setup makes the business the same way in both apps (B322 on the web, B473 on the phone): make it,
// refresh the session so the token holds it, then save its phone. No words here: each app has its own.
// Spec: agent-os/specs/2026-12-26-1900-phone-setup-first-steps
import { toUsPhone } from "./auth/login";
import { DEFAULT_TECH_PERCENT } from "./constants/limits";
import type { ApiClient } from "./contract/client";
import { createBusiness, updateBusinessDetails } from "./contract/identity";
import type { JobType } from "./contract/jobs";
import { oneLine } from "./control-characters";
import { type TradePackKey, tradePackKeys, tradePacks } from "./trade-packs";

/** A checked form: both texts as typed. */
export interface NewBusiness {
  id: string;
  name: string;
  /** The business phone (US). */
  phone: string;
  trade: TradePackKey;
  /** The device's named zone, or null when it has none. */
  timeZone: string | null;
}

export type MadeBusiness =
  /** `savedPack`: an earlier try saved this other trade, and the API keeps the first. */
  | { kind: "done"; savedPack: TradePackKey | null }
  /** `isMade`: the business is there, so its trade can't change any more. `code`: the API's, if it answered. */
  | { kind: "failed"; code: string | null; isMade: boolean }
  /** The id is someone else's: the next try needs a new one. */
  | { kind: "id_taken" };

/** The pack these job types came from, or null when none has just these. */
function packOf(jobTypes: readonly JobType[]): TradePackKey | null {
  const has = new Set(jobTypes.map((one) => one.key));
  const isThis = (pack: TradePackKey) =>
    tradePacks[pack].jobTypes.length === has.size &&
    tradePacks[pack].jobTypes.every((one) => has.has(one.key));
  return tradePackKeys.find(isThis) ?? null;
}

const failed = (isMade: boolean, code: string | null = null): MadeBusiness => ({
  kind: "failed",
  code,
  isMade,
});

/**
 * A retry sends the same `id`: the API answers the saved one, so there is never a second.
 * `refreshSession` says false when it knows the token is still the old one.
 */
export async function makeBusiness(
  api: Pick<ApiClient, "call">,
  refreshSession: () => Promise<boolean>,
  { id, trade, timeZone, ...typed }: NewBusiness,
): Promise<MadeBusiness> {
  const name = oneLine(typed.name);
  const phone = toUsPhone(typed.phone);
  if (timeZone === null || phone === null) return failed(false);
  const created = await api.call(createBusiness, {
    body: { id, name, timeZone, tradePack: trade, defaultTechPercent: DEFAULT_TECH_PERCENT },
  });
  if (!created.ok) {
    const { code } = created.error;
    return code === "business_id_taken" ? { kind: "id_taken" } : failed(false, code);
  }
  // The token must hold the business before PATCH (`business.manage` is read from it).
  if (!(await refreshSession())) return failed(true);
  const isRenamed = created.value.business.name !== name;
  const saved = await api.call(updateBusinessDetails, {
    params: { businessId: id },
    body: { ...(isRenamed && { name }), phone },
  });
  if (!saved.ok) return failed(true, saved.error.code);
  const pack = packOf(created.value.jobTypes);
  return { kind: "done", savedPack: pack === trade ? null : pack };
}
