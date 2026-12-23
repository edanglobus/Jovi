import type { IconName } from "@jovi/ui";

/** The same four tabs for owner and tech (standards/mobile/features.md). `id` is the route's name. */
export const APP_TABS = [
  { id: "today", icon: "home" },
  { id: "jobs", icon: "briefcase" },
  { id: "money", icon: "wallet" },
  { id: "me", icon: "user" },
] as const satisfies readonly { id: string; icon: IconName }[];
export type AppTab = (typeof APP_TABS)[number]["id"];
