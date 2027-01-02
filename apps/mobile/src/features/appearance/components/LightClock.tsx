// The phone's own clock and battery in white, on a blue or black page. The page under others stays open, so only
// while in front.
import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { askLightClock } from "../clock-store";

export function LightClock() {
  const isInFront = useIsFocused();
  useEffect(() => (isInFront ? askLightClock() : undefined), [isInFront]);
  // For Android, and for a `Modal`, which asks the app and not the stack.
  return isInFront ? <StatusBar style="light" /> : null;
}
