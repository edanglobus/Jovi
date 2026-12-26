// The phone's clipboard (B772). Loads lazily: an app built before expo-clipboard has no native module,
// and loading the package would crash it.
import { haptic } from "@jovi/ui";
import { requireOptionalNativeModule } from "expo";
import type * as ExpoClipboard from "expo-clipboard";
import { AccessibilityInfo, Alert } from "react-native";
import { t } from "../../i18n";

const say = (words: string) => AccessibilityInfo.announceForAccessibility(words);

/** False on an app built before it: then nothing offers to copy. */
export const canCopy = (): boolean => requireOptionalNativeModule("ExpoClipboard") !== null;

/** True once it is copied. The phone buzzes and a screen reader says how it went. */
export async function copyText(text: string): Promise<boolean> {
  if (!canCopy()) return false;
  try {
    const { setStringAsync } = require("expo-clipboard") as typeof ExpoClipboard;
    await setStringAsync(text);
    haptic("success");
    say(t("copy.copied"));
    return true;
  } catch {
    haptic("error");
    Alert.alert(t("copy.failed"));
    return false;
  }
}
