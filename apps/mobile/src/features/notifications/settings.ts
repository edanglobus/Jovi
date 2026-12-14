// Notification settings per business (F17, B74): which categories show, the switches, a change
// shown at once and put back when it fails. The API decides who may change what.
// Spec: agent-os/specs/2026-12-14-2140-notification-center
import type {
  ApiResult,
  BusinessActions,
  NotificationCategory,
  NotificationSetting,
} from "@jovi/shared";
import { t } from "../../i18n";
import { loadState } from "./inbox";

/** Tech categories where the person may accept jobs, owner ones where they see every job. */
export function visibleSettings(
  settings: readonly NotificationSetting[],
  actions: BusinessActions,
  businessId: string,
): NotificationSetting[] {
  const can = actions[businessId] ?? [];
  const tech = can.includes("job.accept");
  const owner = can.includes("job.view_all");
  return settings.filter((s) => (s.audience === "tech" ? tech : owner));
}

export interface SettingRow {
  category: NotificationCategory;
  title: string;
  on: boolean;
  disabled: boolean;
  /** "Always on" under a locked switch. */
  note: string | null;
}

export const settingRows = (settings: readonly NotificationSetting[]): SettingRow[] =>
  settings.map((s) => ({
    category: s.category,
    title: t(`notifications.category.${s.category}`),
    on: s.locked || s.enabled,
    disabled: s.locked,
    note: s.locked ? t("notifications.alwaysOn") : null,
  }));

/** The list with one switch changed; the given list is not changed. */
export const applyChange = (
  settings: readonly NotificationSetting[],
  category: NotificationCategory,
  enabled: boolean,
): NotificationSetting[] => settings.map((s) => (s.category === category ? { ...s, enabled } : s));

export interface ChangeOutcome {
  settings: NotificationSetting[];
  /** Said when the change was not saved. */
  message: string | null;
}

/**
 * The change to send for one business, and what to show when the answer comes. A locked
 * category sends nothing. Any failure (also category_locked) puts the switch back.
 */
export function changeAction(
  settings: readonly NotificationSetting[],
  businessId: string,
  category: NotificationCategory,
  enabled: boolean,
) {
  const setting = settings.find((s) => s.category === category);
  if (!setting || setting.locked) return null;
  const before = [...settings];
  return {
    request: { category, body: { businessId, enabled } },
    answer(result: ApiResult<{ setting: NotificationSetting }>): ChangeOutcome {
      if (!result.ok) return { settings: before, message: t("notifications.notSaved") };
      const saved = result.value.setting;
      return { settings: before.map((s) => (s.category === category ? saved : s)), message: null };
    },
  };
}

/** One chip per business, "Business 1", "Business 2" by id; none with one business (no names yet). */
export function businessChips(actions: BusinessActions): { businessId: string; label: string }[] {
  const ids = Object.keys(actions).sort();
  if (ids.length < 2) return [];
  return ids.map((businessId, i) => ({
    businessId,
    label: t("notifications.business", { number: i + 1 }),
  }));
}

/** The first business by id, shown until the person picks another. */
export const firstBusiness = (actions: BusinessActions): string | null =>
  Object.keys(actions).sort()[0] ?? null;

export const settingsRequest = (businessId: string) => ({ query: { businessId } });

/** Which state the settings screen shows; failed and offline offer Try again. */
export function settingsState(query: {
  isPending: boolean;
  hasData: boolean;
  errorCode: string | null;
}): { state: "loading" | "failed" | "offline" | "ready"; tryAgain: boolean } {
  if (query.hasData) return { state: "ready", tryAgain: false };
  return loadState(query);
}
