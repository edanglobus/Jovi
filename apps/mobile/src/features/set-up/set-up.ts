// What setup's two steps decide, with no React (B473). Making the business is `makeBusiness` in
// @jovi/shared, the same as on the web; the API decides every answer.
// Spec: agent-os/specs/2026-12-26-1900-phone-setup-first-steps
import {
  isBusinessName,
  isTimeZone,
  isUuidV7,
  oneLine,
  type TradePackKey,
  toUsPhone,
  tradePackKeys,
  tradePacks,
} from "@jovi/shared";
import type { JobTypeIconName } from "@jovi/ui";
import { t } from "../../i18n";
import type { DeviceStorage } from "../auth";

export const STEPS = 2;

export interface BusinessForm {
  name: string;
  /** As typed (US). */
  phone: string;
}

export type BusinessErrors = Partial<Record<keyof BusinessForm, string>>;

/** Every field's error at once. None means send. */
export function checkBusiness({ name, phone }: BusinessForm): BusinessErrors {
  const errors: BusinessErrors = {};
  if (oneLine(name) === "") errors.name = t("setUp.nameMissing");
  else if (!isBusinessName(name)) errors.name = t("setUp.nameTooLong");
  if (!toUsPhone(phone)) errors.phone = t("setUp.phoneInvalid");
  return errors;
}

/** The server's own reason is never shown. */
export function problemOf(code: string | null): string {
  if (code === "business_limit_reached") return t("setUp.limitReached");
  return t(code === "service_unavailable" ? "setUp.offline" : "setUp.failed");
}

export const trades = tradePackKeys.map((key) => ({
  key,
  name: tradePacks[key].name,
  icon: tradePacks[key].icon as JobTypeIconName,
}));

/** The job on the example receipt; a trade with no list of its own has none. */
export const exampleJob = (trade: TradePackKey) => tradePacks[trade].jobTypes[0]?.name;

/** The phone's named time zone, or null when it gives none. */
export function phoneTimeZone(): string | null {
  const zone: string | undefined = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone && isTimeZone(zone) ? zone : null;
}

const keyOf = (userId: string) => `jovi.setUp.businessId.${userId}`;

/**
 * The id of the business to make. It stays on the phone until the business shows in the session: after a
 * lost answer and a restart the same id goes again, so there is never a second business.
 */
export async function keptBusinessId(
  storage: Pick<DeviceStorage, "getItem" | "setItem">,
  { userId, owned, newId }: { userId: string; owned: Record<string, unknown>; newId: () => string },
): Promise<string> {
  // A failed read stops the try: a new id then could make a second business.
  const kept = await storage.getItem(keyOf(userId));
  if (kept && isUuidV7(kept) && !owned[kept]) return kept;
  return renewBusinessId(storage, userId, newId);
}

/** A new id: the old one is someone else's. */
export async function renewBusinessId(
  storage: Pick<DeviceStorage, "setItem">,
  userId: string,
  newId: () => string,
): Promise<string> {
  const id = newId();
  await storage.setItem(keyOf(userId), id);
  return id;
}
