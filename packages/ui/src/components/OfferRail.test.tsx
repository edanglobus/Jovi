// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the tech, B900): offers side by side.
import { describe, expect, it } from "vitest";
import { offerAt } from "./OfferRail";

describe("which offer is in front", () => {
  const card = 294;
  it("Given the finger moved them, then the nearest one counts", () => {
    expect([0, 100, 160, 304, 470].map((x) => offerAt(x, card, 3))).toEqual([0, 0, 1, 1, 2]);
  });
  it("Given the end, where the last one never reaches the edge, or fewer cards than before, then the last one", () => {
    expect(offerAt(554, card, 3)).toBe(2);
    expect(offerAt(608, card, 2)).toBe(1);
    expect(offerAt(-40, card, 2)).toBe(0);
    expect(offerAt(0, card, 0)).toBe(0);
  });
});
