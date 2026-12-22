import { useEffect } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/** Reads a line aloud when it appears or changes. Android has `aria-live`; VoiceOver has nothing
 * like it, so an iPhone is told. */
export function useAnnounce(line: string | undefined): void {
  useEffect(() => {
    if (line && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(line);
  }, [line]);
}
