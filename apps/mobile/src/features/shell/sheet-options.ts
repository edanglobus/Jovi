import { tokens } from "@jovi/shared";

const FULL_HEIGHT = [1];

/**
 * Options of a route that opens as a native sheet with its own heights, 1 is the full one. On an iPhone
 * the page inside gets no height of its own, so a footer covers the last rows: no footer here.
 */
export const sheetOptions = (detents: number[]) =>
  ({
    presentation: "formSheet",
    sheetGrabberVisible: true,
    sheetAllowedDetents: detents,
    sheetCornerRadius: tokens.radius.phoneCard,
  }) as const;

/** A sheet at full height. An iPhone's `modal` looks the same and gives the page its real height. */
export const fullSheetOptions = (os: string) =>
  os === "ios" ? ({ presentation: "modal" } as const) : sheetOptions(FULL_HEIGHT);

/** One question over the page it is about: the route draws its own sheet, or the whole page (B903). */
export const overPageOptions = {
  presentation: "transparentModal",
  animation: "fade",
  gestureEnabled: false,
  contentStyle: { backgroundColor: "transparent" },
} as const;

/**
 * A sheet that only its own buttons close, for a page where a drag would lose what was typed. Android
 * can't lock a sheet (react-native-screens ignores the option there), so it gets a full page.
 */
export const lockedSheetOptions = (os: string) =>
  os === "ios"
    ? ({ presentation: "modal", gestureEnabled: false } as const)
    : ({ presentation: "modal" } as const);
