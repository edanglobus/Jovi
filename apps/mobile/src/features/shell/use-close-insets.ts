import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsNewLook } from "../appearance";
import { useLockedSheetInsets } from "./use-locked-sheet-insets";

/** In the new look closing a job fills the screen, under the clock; before it, it is a sheet (ADR 0028). */
export function useCloseInsets() {
  const { top, bottom } = useSafeAreaInsets();
  const sheet = useLockedSheetInsets();
  return useIsNewLook() ? { topInset: top, bottomInset: bottom } : sheet;
}
