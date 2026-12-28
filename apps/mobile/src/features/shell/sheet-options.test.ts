// Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4 (Sheet and links)
import { describe, expect, it } from "vitest";
import {
  fullSheetOptions,
  lockedSheetOptions,
  overPageOptions,
  sheetOptions,
} from "./sheet-options";

describe("sheetOptions", () => {
  it("Given heights, then `sheetOptions` is a `formSheet` with a grabber that uses them", () => {
    const full = sheetOptions([1]);
    const drawn = sheetOptions([0.5, 0.82]);

    expect(full).toMatchObject({
      presentation: "formSheet",
      sheetGrabberVisible: true,
      sheetAllowedDetents: [1],
      // `radius/phone-card`
      sheetCornerRadius: 24,
    });
    expect(drawn).toEqual({ ...full, sheetAllowedDetents: [0.5, 0.82] });
  });

  // Spec: agent-os/specs/2026-12-25-2050-iphone-screens (B640). In an iPhone's `formSheet` the page has no
  // height of its own, and the footer covers the last rows.
  it("Given a full sheet, then an iPhone gets a `modal`, and Android the sheet at full height", () => {
    expect(fullSheetOptions("ios")).toEqual({ presentation: "modal" });
    expect(fullSheetOptions("android")).toEqual(sheetOptions([1]));
  });

  it("Given a locked sheet, then an iPhone can't drag it shut, and Android, which can't lock a sheet, gets a full page", () => {
    expect(lockedSheetOptions("ios")).toEqual({
      presentation: "modal",
      gestureEnabled: false,
    });
    expect(lockedSheetOptions("android")).toEqual({ presentation: "modal" });
  });

  it("Given a question over a page (B903), then the page under it shows, and no drag drops what was typed", () => {
    expect(overPageOptions).toMatchObject({
      presentation: "transparentModal",
      gestureEnabled: false,
      contentStyle: { backgroundColor: "transparent" },
    });
  });
});
