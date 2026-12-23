import { tokens } from "@jovi/shared";

const FULL_HEIGHT = [1];

/** Options of a route that opens as a native sheet. `detents` are its heights, 1 is the full one. */
export const sheetOptions = (detents: number[] = FULL_HEIGHT) =>
  ({
    presentation: "formSheet",
    sheetGrabberVisible: true,
    sheetAllowedDetents: detents,
    sheetCornerRadius: tokens.radius.phoneCard,
  }) as const;

/**
 * A sheet that only its own buttons close, for a page where a drag would lose what was typed. Android
 * can't lock a sheet (react-native-screens ignores the option there), so it gets a full page.
 */
export const lockedSheetOptions = (os: string) =>
  os === "android"
    ? ({ presentation: "modal" } as const)
    : ({ ...sheetOptions(), sheetGrabberVisible: false, gestureEnabled: false } as const);
