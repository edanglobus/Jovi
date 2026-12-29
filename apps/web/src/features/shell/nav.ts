// The sidebar's sections, in order (design/v4/screens-ledger.png, B344). Adding or moving a
// section is one line here. Each shows when any business gives its action: display only, the API
// checks every call (permissions.md). Inventory is F14 (V1): add its line then.
import type { BusinessActions, PermissionKey } from "@jovi/shared";
import type { TextKey } from "../../i18n";
import type { IconName } from "../ui";

/** "list" in the items, "bottom" pinned under them (Settings). */
export type NavPlace = "list" | "bottom";

export type NavSection = {
  key: string;
  path: string;
  icon: IconName;
  labelKey: TextKey;
  place: NavPlace;
  action: PermissionKey;
};

export const NAV_SECTIONS = [
  {
    key: "today",
    path: "/",
    icon: "home",
    labelKey: "nav.today",
    place: "list",
    action: "job.view_all",
  },
  {
    key: "calendar",
    path: "/calendar",
    icon: "calendar",
    labelKey: "nav.calendar",
    place: "list",
    action: "job.view_all",
  },
  {
    key: "jobs",
    path: "/jobs",
    icon: "briefcase",
    labelKey: "nav.jobs",
    place: "list",
    action: "job.view_all",
  },
  {
    key: "money",
    path: "/money",
    icon: "wallet",
    labelKey: "nav.money",
    place: "list",
    action: "balance.view_all",
  },
  {
    key: "insights",
    path: "/insights",
    icon: "chart",
    labelKey: "nav.insights",
    place: "list",
    action: "analytics.view_all",
  },
  {
    key: "customers",
    path: "/customers",
    icon: "users",
    labelKey: "nav.customers",
    place: "list",
    action: "customer.view",
  },
  {
    key: "team",
    path: "/team",
    icon: "user",
    labelKey: "nav.team",
    place: "list",
    action: "team.manage",
  },
  {
    key: "settings",
    path: "/settings",
    icon: "settings",
    labelKey: "nav.settings",
    place: "bottom",
    action: "business.manage",
  },
] as const satisfies readonly NavSection[];

export type SectionKey = (typeof NAV_SECTIONS)[number]["key"];

/** The section a path belongs to: its own path or a page under it. "/" only matches itself. */
export function activeSection(
  pathname: string,
  sections: readonly NavSection[] = NAV_SECTIONS,
): string | null {
  const match = sections.find(
    (section) =>
      pathname === section.path ||
      (section.path !== "/" && pathname.startsWith(`${section.path}/`)),
  );
  return match?.key ?? null;
}

/** The path a page belongs under in the menu: History opened from Money stays there. */
export const menuPath = (pathname: string, search: Record<string, unknown>): string =>
  pathname === "/insights/history" && search.from === "money" ? "/money" : pathname;

/** Sections whose action any of the person's businesses gives. */
export function visibleSections(
  businesses: BusinessActions,
  sections: readonly NavSection[] = NAV_SECTIONS,
): NavSection[] {
  const actions = new Set(Object.values(businesses).flat());
  return sections.filter((section) => actions.has(section.action));
}

/** The pages of Settings but its first, which is Settings itself. */
const SETTINGS_PAGES = [
  { path: "/settings/job-types", icon: "settings", labelKey: "settings.tab.jobTypes" },
  { path: "/settings/account", icon: "user", labelKey: "settings.tab.account" },
  { path: "/settings/appearance", icon: "settings", labelKey: "settings.tab.appearance" },
  { path: "/settings/help", icon: "settings", labelKey: "settings.tab.help" },
] as const satisfies readonly Pick<NavSection, "path" | "icon" | "labelKey">[];

/** Every page of the menu, for Find (B911). */
export function menuPages(
  businesses: BusinessActions,
): Pick<NavSection, "path" | "icon" | "labelKey">[] {
  const shown = visibleSections(businesses);
  return shown.some(({ key }) => key === "settings") ? [...shown, ...SETTINGS_PAGES] : shown;
}

export const toggleCollapsed = (collapsed: boolean): boolean => !collapsed;
