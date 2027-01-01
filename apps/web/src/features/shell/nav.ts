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

/** The menu of the new look in its groups (design/v4/servlex-look/22-today-colors-web.webp). */
const GROUPS: readonly (readonly SectionKey[])[] = [
  ["today", "calendar", "jobs", "customers"],
  ["money", "insights"],
  ["team"],
];

/** The person's pages by group; a group with none is left out. A page of no group stands in the last. */
export function groupedSections(sections: readonly NavSection[]): NavSection[][] {
  const list = sections.filter(({ place }) => place === "list");
  const known = new Set<string>(GROUPS.flat());
  const inOrder = (keys: readonly string[]) =>
    keys.flatMap((key) => list.find((section) => section.key === key) ?? []);
  const groups = GROUPS.map(inOrder);
  groups.at(-1)?.push(...list.filter(({ key }) => !known.has(key)));
  return groups.filter((group) => group.length > 0);
}

/** The pages of the bar on a phone's window; the others are under More. */
const TAB_KEYS: readonly SectionKey[] = ["today", "jobs", "money"];

export const tabSections = (businesses: BusinessActions): NavSection[] =>
  visibleSections(businesses).filter(({ key }) => TAB_KEYS.some((tab) => tab === key));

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
): (Pick<NavSection, "path" | "icon" | "labelKey"> & { isInMenu: boolean })[] {
  const shown = visibleSections(businesses).map((one) => ({ ...one, isInMenu: true }));
  if (!shown.some(({ key }) => key === "settings")) return shown;
  return [...shown, ...SETTINGS_PAGES.map((one) => ({ ...one, isInMenu: false }))];
}

export const toggleCollapsed = (collapsed: boolean): boolean => !collapsed;
