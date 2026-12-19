/** The same four tabs for owner and tech (standards/mobile/features.md). */
export const APP_TABS = ["today", "jobs", "money", "me"] as const;
export type AppTab = (typeof APP_TABS)[number];
