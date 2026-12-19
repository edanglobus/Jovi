// Spec: agent-os/specs/2026-12-15-1510-photo-shrink (B171: long edge 1600 px, whole pixels)
import { describe, expect, it } from "vitest";
import { fitLongEdge, PHOTO_LONG_EDGE, photoRuleFor } from "./photo-size";

describe("photo size", () => {
  it("Given a 4000 x 3001 photo, when its size is worked out, then the long edge is exactly 1600 and both sides are whole pixels", () => {
    const width = 4000;
    const height = 3001;

    const size = fitLongEdge(width, height, PHOTO_LONG_EDGE);

    expect(PHOTO_LONG_EDGE).toBe(1600);
    expect(Math.max(size.width, size.height)).toBe(1600);
    expect(size.width).toBe(1600);
    expect(Number.isInteger(size.width)).toBe(true);
    expect(Number.isInteger(size.height)).toBe(true);
    expect(size.height).toBe(Math.round((3001 * 1600) / 4000));
  });

  it("Given the kinds `photo` and `receipt`, when their rule is read, then `photo` is 1600 px at 0.7 and `receipt` is 2400 px at 0.8", () => {
    const photo = photoRuleFor("photo");
    const receipt = photoRuleFor("receipt");

    expect(photo).toEqual({ longEdge: 1600, quality: 0.7 });
    expect(receipt).toEqual({ longEdge: 2400, quality: 0.8 });
  });
});
