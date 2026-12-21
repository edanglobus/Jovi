// Settle-up day (B195, design 268:9263): the Me row, the sheet's words, the preview and the save.
// The API decides the saved day's date; this words it and previews a day not saved yet.
// Spec: agent-os/specs/2026-12-21-0630-settle-up-day
import {
  type ApiClient,
  type BusinessDetails,
  DEFAULT_LOCALE,
  DEFAULT_SETTLE_UP_WEEKDAY,
  formatDay,
  nextSettleUpOn,
  type SettleUpDay,
  updateBusinessDetails,
  WEEK_MONDAY_FIRST,
  weekdayName,
} from "@jovi/shared";
import { t } from "../../i18n";

type Call = ApiClient["call"];

/** Who may change the day (product-spec 8.6). Display only: the API checks. */
const CHANGES_DAY = "business.manage";

/** The business whose day the Me row shows: the first, by id, where the token gives business.manage. */
export function settleUpBusiness(
  businesses: Readonly<Record<string, readonly string[]>>,
): string | null {
  const [businessId] = Object.keys(businesses)
    .filter((id) => businesses[id]?.includes(CHANGES_DAY))
    .sort();
  return businessId ?? null;
}

const dayName = (weekday: number) => weekdayName(weekday, DEFAULT_LOCALE);

export interface SettleUpRow {
  businessId: string;
  label: string;
  value: string;
}

/** The Me tab's "Settle-up day" row with the saved day; null without business.manage. */
export function settleUpRow(
  businesses: Readonly<Record<string, readonly string[]>>,
  business: BusinessDetails | undefined,
): SettleUpRow | null {
  if (!business || !businesses[business.id]?.includes(CHANGES_DAY)) return null;
  return {
    businessId: business.id,
    label: t("businessSettings.settleUp.title"),
    value: dayName(business.settleUp.weekday),
  };
}

export interface SettleUpSheet {
  title: string;
  body: string;
  days: { weekday: number; name: string; hint: string | null; checked: boolean }[];
  summary: { closesLabel: string; closesOn: string; everyLabel: string; every: string };
  save: { label: string };
}

/** The sheet for a pick: the saved day shows the API's date, another day a preview. */
export function settleUpSheet(input: {
  saved: SettleUpDay;
  picked: number;
  timeZone: string;
  now: Date;
}): SettleUpSheet {
  const { saved, picked } = input;
  const nextOn =
    picked === saved.weekday ? saved.nextOn : nextSettleUpOn(picked, input.now, input.timeZone);
  return {
    title: t("businessSettings.settleUp.title"),
    body: t("businessSettings.settleUp.body"),
    days: WEEK_MONDAY_FIRST.map((weekday) => ({
      weekday,
      name: dayName(weekday),
      hint: weekday === DEFAULT_SETTLE_UP_WEEKDAY ? t("businessSettings.settleUp.default") : null,
      checked: weekday === picked,
    })),
    summary: {
      closesLabel: t("businessSettings.settleUp.closes"),
      closesOn: formatDay(nextOn, DEFAULT_LOCALE),
      everyLabel: t("businessSettings.settleUp.every"),
      every: dayName(picked),
    },
    save: { label: t("businessSettings.settleUp.save") },
  };
}

export type SettleUpSaveOutcome =
  | { kind: "unchanged"; closes: true }
  | { kind: "saved"; closes: true; row: string }
  /** 403 or 404: no longer allowed; the row hides. */
  | { kind: "gone"; closes: true; hideRow: true }
  | { kind: "offline" | "failed"; closes: false; picked: number; text: string };

/** The read History asks with (features/history use-history-months.ts). */
const historyMonthsKey = (businessId: string) => ["historyMonths", businessId] as const;

/**
 * Sends only the picked day. Saved: History's months are forgotten so they ask again for the
 * new date. The same day again sends nothing.
 */
export async function saveSettleUpDay(deps: {
  call: Call;
  businessId: string;
  saved: number;
  picked: number;
  forget: (queryKey: readonly unknown[]) => Promise<void>;
}): Promise<SettleUpSaveOutcome> {
  if (deps.picked === deps.saved) return { kind: "unchanged", closes: true };
  const answer = await deps.call(updateBusinessDetails, {
    params: { businessId: deps.businessId },
    body: { settleUpWeekday: deps.picked },
  });
  if (answer.ok) {
    await deps.forget(historyMonthsKey(deps.businessId));
    return { kind: "saved", closes: true, row: dayName(answer.value.business.settleUp.weekday) };
  }
  if (answer.error.code === "permission_denied" || answer.error.code === "not_found") {
    return { kind: "gone", closes: true, hideRow: true };
  }
  const away = answer.error.code === "service_unavailable";
  return {
    kind: away ? "offline" : "failed",
    closes: false,
    picked: deps.picked,
    text: away ? t("businessSettings.settleUp.offline") : t("businessSettings.settleUp.failed"),
  };
}
