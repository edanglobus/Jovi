// Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4 (Sheet and links)
import { describe, expect, it } from "vitest";
import { lockedSheetOptions, sheetOptions } from "./sheet-options";

describe("sheetOptions", () => {
  it("Given `sheetOptions()`, then it is a `formSheet` with a grabber at full height; given heights, then it uses them", () => {
    const full = sheetOptions();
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

  it("Given a locked sheet, then an iPhone can't drag it shut, and Android, which can't lock a sheet, gets a full page", () => {
    expect(lockedSheetOptions("ios")).toMatchObject({
      presentation: "formSheet",
      gestureEnabled: false,
      sheetGrabberVisible: false,
    });
    expect(lockedSheetOptions("android")).toEqual({ presentation: "modal" });
  });
});
