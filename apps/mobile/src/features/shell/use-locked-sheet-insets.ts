import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Room for the phone's bars on a `modal` route or one with `lockedSheetOptions`: on Android it is a full page, under the clock. */
export function useLockedSheetInsets() {
  const { top, bottom } = useSafeAreaInsets();
  return { topInset: Platform.OS === "android" ? top : 0, bottomInset: bottom };
}
