// The sidebar's sections, in order (design/components/15-web.png). Adding or moving a section
// is one line here. Each shows when any business gives its action: display only, the API
// checks every call (permissions.md). Inventory is F14 (V1): add its line then.
import type { BusinessActions, PermissionKey } from "@jovi/shared";
import type { TextKey } from "../../i18n";
import type { IconName } from "../ui";

export type NavGroup = "work" | "money" | "people";

export type NavSection = {
  key: string;
  path: string;
  icon: IconName;
  labelKey: TextKey;
  group: NavGroup;
  action: PermissionKey;
};

export const NAV_SECTIONS = [
  {
    key: "dashboard",
    path: "/",
    icon: "home",
    labelKey: "nav.dashboard",
    group: "work",
    action: "job.view_all",
  },
  {
    key: "calendar",
    path: "/calendar",
    icon: "calendar",
    labelKey: "nav.calendar",
    group: "work",
    action: "job.view_all",
  },
  {
    key: "jobs",
    path: "/jobs",
    icon: "list",
    labelKey: "nav.jobs",
    group: "work",
    action: "job.view_all",
  },
  {
    key: "customers",
    path: "/customers",
    icon: "users",
    labelKey: "nav.customers",
    group: "work",
    action: "customer.view",
  },
  {
    key: "money",
    path: "/money",
    icon: "wallet",
    labelKey: "nav.money",
    group: "money",
    action: "balance.view_all",
  },
  {
    key: "insights",
    path: "/insights",
    icon: "chart",
    labelKey: "nav.insights",
    group: "money",
    action: "analytics.view_all",
  },
  {
    key: "team",
    path: "/team",
    icon: "user",
    labelKey: "nav.team",
    group: "people",
    action: "team.manage",
  },
  {
    key: "settings",
    path: "/settings",
    icon: "settings",
    labelKey: "nav.settings",
    group: "people",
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

/** Sections whose action any of the person's businesses gives. */
export function visibleSections(
  businesses: BusinessActions,
  sections: readonly NavSection[] = NAV_SECTIONS,
): NavSection[] {
  const actions = new Set(Object.values(businesses).flat());
  return sections.filter((section) => actions.has(section.action));
}

export const toggleCollapsed = (collapsed: boolean): boolean => !collapsed;
