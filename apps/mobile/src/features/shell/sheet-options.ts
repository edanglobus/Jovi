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
