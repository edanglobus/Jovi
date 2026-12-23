// The tabs of Settings (B324, design v0-release/web-delete-account). A new tab is one line here and
// its route in src/routes.
import type { BusinessActions } from "@jovi/shared";
import type { TextKey } from "../../i18n";
import { viewAllBusiness } from "../ui";

export type SettingsTabKey = "business" | "account" | "help";

const SETTINGS_TABS = [
  { key: "business", path: "/settings", labelKey: "settings.tab.business" },
  { key: "account", path: "/settings/account", labelKey: "settings.tab.account" },
  { key: "help", path: "/settings/help", labelKey: "settings.tab.help" },
] as const satisfies readonly { key: SettingsTabKey; path: string; labelKey: TextKey }[];

/** The business the Business tab shows: the first by id with business.manage. Display only. */
export const settingsBusiness = (businesses: BusinessActions): string | null =>
  viewAllBusiness(businesses, "business.manage");

/** Business only for those who manage one. */
export const visibleTabs = (businesses: BusinessActions) =>
  SETTINGS_TABS.filter(({ key }) => key !== "business" || settingsBusiness(businesses) !== null);
