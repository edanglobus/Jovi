// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (B674): the old screens in Dark.
import { describe, expect, it } from "vitest";
import type { Background, Look } from "./colors-for";
import { contrastRatio } from "./contrast";
import { colors } from "./legacy";
import { legacyColorsFor } from "./legacy-colors-for";
import { SCENES } from "./scenes/scene";

const BACKGROUNDS: Background[] = ["clean", "street", "sky", "sand", "sage", ...SCENES];
const LOOKS: Look[] = ["light", "dark"];
const every = LOOKS.flatMap((look) => BACKGROUNDS.map((one) => [look, one] as const));

describe("the v3 colors of a look (B674)", () => {
  it("Given Light and Clean, then every value is the same as before", () => {
    expect(legacyColorsFor("light", "clean")).toEqual(colors);
  });

  it.each(every)("Given %s on %s, then words can be read on what they stand on", (look, on) => {
    const c = legacyColorsFor(look, on);
    const pairs = [
      ...[c.background, c.surface, c.warm, c.soft].flatMap((under) => [
        [c.ink, under],
        [c.inkMuted, under],
      ]),
      [c.accent, c.surface],
      [c.accent, c.accentSoft],
      [c.accentFillInk, c.accentFill],
      [c.danger, c.surface],
      [c.danger, c.dangerSoft],
      [c.surface, c.ink],
      [c.surface, c.accent],
    ];

    const low = pairs.filter(([word = "", under = ""]) => contrastRatio(word, under) < 4.4);

    expect(low).toEqual([]);
  });

  it("Given Dark, then no light box is left", () => {
    const c = legacyColorsFor("dark", "clean");
    const boxes = [c.background, c.surface, c.warm, c.soft, c.accentSoft, c.accentFill];
    const soft = [c.successSoft, c.warningSoft, c.dangerSoft, c.separator];

    for (const box of [...boxes, ...soft]) expect(contrastRatio(c.ink, box)).toBeGreaterThan(7);
  });
});
