// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background): the words are never over
// houses or the mascot.
import { describe, expect, it } from "vitest";
import { MASCOT_FROM, MASCOT_SIZE, streetRoom } from "./street-room";

describe("room for the street", () => {
  it("Given a usual phone and a short line, then the last house stands at the screen's end, as designed", () => {
    expect(streetRoom({ pageWidth: 393, wordsEnd: 186 })).toBe(209);
  });

  it("Given a longer line, then the houses start after it and he is whole on the screen", () => {
    const start = streetRoom({ pageWidth: 393, wordsEnd: 225 });

    expect(start).toBe(237);
    expect(237 + MASCOT_FROM + MASCOT_SIZE).toBeLessThanOrEqual(393);
  });

  it.each([
    ["a long line or large text", 393, 260],
    ["a narrow phone", 320, 186],
    ["words not measured yet", 393, null],
  ])("Given %s, then no house and no mascot shows", (_, pageWidth, wordsEnd) => {
    expect(streetRoom({ pageWidth, wordsEnd })).toBeNull();
  });
});
