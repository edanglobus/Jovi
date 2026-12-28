// Notification settings per business (F17, B74): which categories show, the switches, a change
// shown at once and put back when it fails. The API decides who may change what.
// Spec: agent-os/specs/2026-12-14-2140-notification-center
import type {
  ApiResult,
  BusinessActions,
  NotificationSetting,
  NotificationSwitch,
} from "@jovi/shared";
import { t } from "../../i18n";
import { loadState } from "./inbox";

/** Tech categories where the person may accept jobs, owner ones where they see every job, and those for everyone. */
export function visibleSettings(
  settings: readonly NotificationSetting[],
  actions: BusinessActions,
  businessId: string,
): NotificationSetting[] {
  const { tech, owner } = audiences(actions, businessId);
  const shown = { tech, owner, everyone: true };
  return settings.filter((s) => shown[s.audience]);
}

function audiences(actions: BusinessActions, businessId: string) {
  const can = actions[businessId] ?? [];
  return { tech: can.includes("job.accept"), owner: can.includes("job.view_all") };
}

/** Businesses, by id, where the person can see at least one category. */
function settingsBusinesses(actions: BusinessActions): string[] {
  return Object.keys(actions)
    .filter((id) => {
      const { tech, owner } = audiences(actions, id);
      return tech || owner;
    })
    .sort();
}

export interface SettingRow {
  category: NotificationSwitch;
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

type SettingGroup = "mine" | "team" | "money" | "customers";

const GROUPS: readonly SettingGroup[] = ["mine", "team", "money", "customers"];

/** Every switch has a group, so a new kind can't be left off the page. */
const groupOf: Record<NotificationSwitch, SettingGroup> = {
  job_offer: "mine",
  job_changed: "mine",
  job_reminder: "mine",
  job_taken: "team",
  job_not_taken: "team",
  job_handed_back: "team",
  job_stuck: "team",
  job_added: "team",
  job_closed: "team",
  evening_summary: "team",
  week_closed: "money",
  fix_answered: "money",
  fix_requested: "money",
  invoice_email_failed: "customers",
  estimate_email_failed: "customers",
  estimate_approved: "customers",
  estimate_declined: "customers",
};

/** The switches by what they are about; a group with none does not show. */
export const settingGroups = (settings: readonly NotificationSetting[]) =>
  GROUPS.map((group) => ({
    group,
    title: t(`notifications.group.${group}`),
    rows: settingRows(settings.filter((s) => groupOf[s.category] === group)),
  })).filter(({ rows }) => rows.length > 0);

/** The list with one switch changed; the given list is not changed. */
export const applyChange = (
  settings: readonly NotificationSetting[],
  category: NotificationSwitch,
  enabled: boolean,
): NotificationSetting[] => settings.map((s) => (s.category === category ? { ...s, enabled } : s));

export interface ChangeOutcome {
  settings: NotificationSetting[];
  /** Said when the change was not saved, or no answer came. */
  message: string | null;
}

const notSaved = (code: string) =>
  code === "service_unavailable" ? "common.noAnswer" : "notifications.notSaved";

/**
 * The change to send for one business, and what to show when the answer comes. A locked
 * category sends nothing. Any failure (also category_locked) puts the switch back. The answer
 * changes only this category in the list shown now, so quick changes don't undo each other.
 */
export function changeAction(
  settings: readonly NotificationSetting[],
  businessId: string,
  category: NotificationSwitch,
  enabled: boolean,
) {
  const setting = settings.find((s) => s.category === category);
  if (!setting || setting.locked) return null;
  return {
    request: { category, body: { businessId, enabled } },
    answer(
      result: ApiResult<{ setting: NotificationSetting }>,
      shown: readonly NotificationSetting[],
    ): ChangeOutcome {
      const value = result.ok ? result.value.setting : setting;
      return {
        settings: shown.map((s) => (s.category === category ? value : s)),
        message: result.ok ? null : t(notSaved(result.error.code)),
      };
    },
  };
}

/**
 * One chip per business with a category to show, "Business 1", "Business 2" by id; none with
 * one such business (no names yet).
 */
export function businessChips(actions: BusinessActions): { businessId: string; label: string }[] {
  const ids = settingsBusinesses(actions);
  if (ids.length < 2) return [];
  return ids.map((businessId, i) => ({
    businessId,
    label: t("notifications.business", { number: i + 1 }),
  }));
}

/** The first business by id with a category to show, shown until the person picks another. */
export const firstBusiness = (actions: BusinessActions): string | null =>
  settingsBusinesses(actions)[0] ?? null;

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
