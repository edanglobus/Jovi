// Spec: agent-os/specs/2026-12-20-1926-web-fix-request-accept-pay (B241, Money edge cases). The
// correction pieces both drawers share, moved down from jobs into features/ui. Tested through the
// ui door. Assumed shape of `correction.ts` (exported from `index.ts`):
// - correctionCents(text) -> cents, or null when blank, not money or above the close limit
// - changeText(beforeCents, afterCents) -> "$126.00 → $112.00"
// - correctionErrorText(code), readCorrectionPreview(...), saveCorrection(...) as jobs had them
import { MAX_CLOSE_CENTS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import * as ui from ".";

describe("shared correction amount", () => {
  it('Given "380", "$380.00" or "1,250.5", when read, then it is 38000, 38000 and 125050 cents; "0" is 0 cents and valid; more than 2 decimals or above the close limit is not valid', () => {
    const texts = ["380", "$380.00", "1,250.5", "0", "380.005", `${MAX_CLOSE_CENTS / 100 + 1}`];

    const read = texts.map((one) => ui.correctionCents(one));

    expect(read).toEqual([38000, 38000, 125050, 0, null, null]);
  });

  it('Given the saved and new tech share, when worded, then it reads "$126.00 → $112.00"', () => {
    const before = 12600;

    const words = ui.changeText(before, 11200);

    expect(words).toBe("$126.00 → $112.00");
  });

  it("Given the ui door, when the moved correction pieces are looked up, then the preview and save calls and the error words are there", () => {
    const pieces = {
      readCorrectionPreview: ui.readCorrectionPreview,
      saveCorrection: ui.saveCorrection,
      correctionErrorText: ui.correctionErrorText,
    };

    const kinds = Object.values(pieces).map((one) => typeof one);

    expect(kinds).toEqual(["function", "function", "function"]);
  });
});
