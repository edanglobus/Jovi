// Spec: agent-os/specs/2026-12-15-1510-photo-shrink (B171: long edge 1600 px, whole pixels)
import { describe, expect, it } from "vitest";
import { fitLongEdge, PHOTO_LONG_EDGE } from "./photo-size";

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
});
