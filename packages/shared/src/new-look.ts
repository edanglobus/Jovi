// Whether the Servlex look shows (ADR 0028), the same in both apps. Goes with the old pages in B920.
import type { AppConfig } from "./config/app-config";

/** off: today's pages. choice: each person picks on their own device. on: everyone has the new look. */
export type NewLookSetting = "off" | "choice" | "on";

/** What this device keeps. */
export type NewLookPick = "on" | "off";

export const newLookSetting = (config: AppConfig): NewLookSetting =>
  config.EXPO_PUBLIC_NEW_LOOK ?? "off";

/** The saved word as a pick; one this version does not know is off. */
export const newLookPickOf = (saved: string | null): NewLookPick => (saved === "on" ? "on" : "off");

export const isNewLookOn = (setting: NewLookSetting, picked: NewLookPick): boolean =>
  setting === "on" || (setting === "choice" && picked === "on");
