// Which look the app shows (B672), the same in both apps. A choice on the person's own device.
import type { Look } from "@jovi/tokens";

export type { Look };

/** `device`: "Same as computer" on the web, "Same as phone" on the phone. */
export const LOOK_CHOICES = ["light", "dark", "device"] as const;
export type LookChoice = (typeof LOOK_CHOICES)[number];

export const DEFAULT_LOOK_CHOICE: LookChoice = "light";

/** The saved word as a choice; one this version does not know is the default. */
export const lookChoiceOf = (saved: string | null): LookChoice =>
  LOOK_CHOICES.find((choice) => choice === saved) ?? DEFAULT_LOOK_CHOICE;

export function shownLook(choice: LookChoice, isDeviceDark: boolean): Look {
  if (choice === "device") return isDeviceDark ? "dark" : "light";
  return choice;
}
