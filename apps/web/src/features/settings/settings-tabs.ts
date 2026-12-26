// The tabs of Settings (B324, design v0-release/web-delete-account). A new tab is one line here and
// its route in src/routes.
import type { BusinessActions } from "@jovi/shared";
import type { TextKey } from "../../i18n";
import { viewAllBusiness } from "../ui";

export type SettingsTabKey = "business" | "jobTypes" | "account" | "appearance" | "help";

const SETTINGS_TABS = [
  { key: "business", path: "/settings", labelKey: "settings.tab.business" },
  { key: "jobTypes", path: "/settings/job-types", labelKey: "settings.tab.jobTypes" },
  { key: "account", path: "/settings/account", labelKey: "settings.tab.account" },
  { key: "appearance", path: "/settings/appearance", labelKey: "settings.tab.appearance" },
  { key: "help", path: "/settings/help", labelKey: "settings.tab.help" },
] as const satisfies readonly { key: SettingsTabKey; path: string; labelKey: TextKey }[];

/** The business Business and Job types show: the first by id with business.manage. Display only. */
export const settingsBusiness = (businesses: BusinessActions): string | null =>
  viewAllBusiness(businesses, "business.manage");

/** Those who only see their own account, look and help. */
const PERSONAL_TABS: readonly SettingsTabKey[] = ["account", "appearance", "help"];

/** Business and Job types only for those who manage a business. */
export const visibleTabs = (businesses: BusinessActions) =>
  SETTINGS_TABS.filter(
    ({ key }) => PERSONAL_TABS.includes(key) || settingsBusiness(businesses) !== null,
  );
