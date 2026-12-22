import { requireOptionalNativeModule } from "expo";
import type * as ExpoHaptics from "expo-haptics";

/** What the phone tells the hand: how an action ended, or one `tick` for a pick that moved. */
export type HapticKind = "success" | "warning" | "error" | "tick";

/** Plays a haptic. Never throws and never waits: a phone that can't play one stays silent. */
export function haptic(kind: HapticKind): void {
  play(kind).catch(() => {
    // The phone refused it: a haptic is never worth an error.
  });
}

async function play(kind: HapticKind): Promise<void> {
  // An app built before expo-haptics has no native module, and loading the package would crash it.
  if (!requireOptionalNativeModule("ExpoHaptics")) return;
  const haptics = require("expo-haptics") as typeof ExpoHaptics;
  if (kind === "tick") return haptics.selectionAsync();
  const { Success, Warning, Error: Failure } = haptics.NotificationFeedbackType;
  const types = { success: Success, warning: Warning, error: Failure };
  return haptics.notificationAsync(types[kind]);
}
