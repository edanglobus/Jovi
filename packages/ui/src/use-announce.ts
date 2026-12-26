import { useEffect } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/** Reads a line aloud when it appears or changes. Android has `aria-live`; VoiceOver has nothing
 * like it, so an iPhone is told. `waits`: after what is being said, so two lines are both heard. */
export function useAnnounce(line: string | undefined, waits = false): void {
  useEffect(() => {
    if (!line || Platform.OS !== "ios") return;
    if (waits) AccessibilityInfo.announceForAccessibilityWithOptions(line, { queue: true });
    else AccessibilityInfo.announceForAccessibility(line);
  }, [line, waits]);
}
