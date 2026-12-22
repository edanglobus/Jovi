import { describe, expect, it } from "vitest";
import { checkContrast, contrastRatio } from "./contrast";

describe("contrast check", () => {
  it("Given #767676 on #FFFFFF, when contrastRatio runs, then it answers 4.54 (2 places); #000000 on #FFFFFF answers 21 and the order of the two colors does not matter", () => {
    expect(contrastRatio("#767676", "#FFFFFF")).toBe(4.54);
    expect(contrastRatio("#000000", "#FFFFFF")).toBe(21);
    expect(contrastRatio("#FFFFFF", "#000000")).toBe(21);
    expect(contrastRatio("#FFFFFF", "#767676")).toBe(4.54);
  });

  it("Given a pair list with one text pair under 4.5:1, when checkContrast runs, then it answers that pair with its names, ratio and bar; a non-text pair passes at 3:1", () => {
    const colors = {
      "text/ok": "#000000",
      "text/weak": "#959595",
      "dot/x": "#949494",
      "bg/white": "#FFFFFF",
    };

    const failures = checkContrast(
      [
        { foreground: "text/ok", background: "bg/white", kind: "text" },
        { foreground: "text/weak", background: "bg/white", kind: "text" },
        { foreground: "dot/x", background: "bg/white", kind: "non-text" },
      ],
      colors,
    );

    expect(contrastRatio("#949494", "#FFFFFF")).toBeGreaterThanOrEqual(3);
    expect(contrastRatio("#949494", "#FFFFFF")).toBeLessThan(4.5);
    expect(failures).toEqual([
      {
        foreground: "text/weak",
        background: "bg/white",
        ratio: contrastRatio("#959595", "#FFFFFF"),
        bar: 4.5,
      },
    ]);
  });

  it("Given a pair whose name is not in the colors, when checkContrast runs, then it throws with the name", () => {
    expect(() =>
      checkContrast([{ foreground: "text/none", background: "bg/white", kind: "text" }], {
        "bg/white": "#FFFFFF",
      }),
    ).toThrow("text/none");
  });
});
