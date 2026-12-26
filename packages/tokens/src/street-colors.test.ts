// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (B676): the ground runs on under Today's content.
import { describe, expect, it } from "vitest";
import { colorsFor } from "./colors-for";
import { contrastRatio } from "./contrast";
import { streetColors } from "./street-colors";

describe("the street's ground", () => {
  it.each([
    ["morning", "light"],
    ["evening", "light"],
    ["night", "dark"],
  ] as const)("Given the %s street, then a note on its ground can be read", (sky, look) => {
    const { text, status } = colorsFor(look, "street");
    const { ground } = streetColors[sky];

    for (const words of [text.primary, text.secondary, text.tertiary, status.danger]) {
      expect(contrastRatio(words, ground)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
