// The tabs of Settings (B324, design v0-release/web-delete-account). A new tab is one line here and
// its route in src/routes.
import type { TextKey } from "../../i18n";

export type SettingsTabKey = "business" | "account" | "help";

export const SETTINGS_TABS = [
  { key: "business", path: "/settings", labelKey: "settings.tab.business" },
  { key: "account", path: "/settings/account", labelKey: "settings.tab.account" },
  { key: "help", path: "/settings/help", labelKey: "settings.tab.help" },
] as const satisfies readonly { key: SettingsTabKey; path: string; labelKey: TextKey }[];
