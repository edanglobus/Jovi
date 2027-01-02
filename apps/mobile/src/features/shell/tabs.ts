import type { IconName } from "@jovi/ui";

/** The same four tabs for owner and tech (standards/mobile/features.md). `id` is the route's name. */
export const APP_TABS = [
  { id: "today", icon: "home" },
  { id: "jobs", icon: "briefcase" },
  { id: "money", icon: "wallet" },
  { id: "me", icon: "user" },
] as const satisfies readonly { id: string; icon: IconName }[];
export type AppTab = (typeof APP_TABS)[number]["id"];

/** Opened from More, or from a page: they have the bar under them, with More on. */
export const MORE = "more";
/** Every page that stands over the bar. */
export const TAB_ROUTES = ["today", "jobs", "calendar", "my-schedule", "money", "me"] as const;

export type BarAccess = { hasCalendar: boolean; hasSchedule: boolean };

/** The bar of the new look (B997): the day's work, and More for the rest. A tech's own week stands for the calendar. */
export function barTabs({ hasCalendar, hasSchedule }: BarAccess) {
  const week = hasCalendar
    ? ({ id: "calendar", icon: "calendar", label: "calendar.open" } as const)
    : hasSchedule
      ? ({ id: "my-schedule", icon: "calendar", label: "tabs.schedule" } as const)
      : null;
  return [
    { id: "today", icon: "home", label: "tabs.today" } as const,
    { id: "jobs", icon: "briefcase", label: "tabs.jobs" } as const,
    ...(week ? [week] : []),
    { id: MORE, icon: "menu", label: "tabs.more" } as const,
  ];
}
