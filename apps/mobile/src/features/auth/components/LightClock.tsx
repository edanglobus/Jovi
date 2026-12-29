// The phone's own clock and battery in white, on a blue page. The page under others stays open, so only while in front.
import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";

export const LightClock = () => (useIsFocused() ? <StatusBar style="light" /> : null);
