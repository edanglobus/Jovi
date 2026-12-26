// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background): the words are never over
// houses or the mascot.
import { describe, expect, it } from "vitest";
import { pictureRoom } from "./picture-room";

/** The street's own sizes. */
const STREET = { width: 184, needs: 152 };

describe("room for a picture beside the title", () => {
  it("Given a usual phone and a short line, then the last house stands at the screen's end, as designed", () => {
    expect(pictureRoom({ ...STREET, pageWidth: 393, wordsEnd: 186 })).toBe(209);
  });

  it("Given a longer line, then the houses start after it and he is whole on the screen", () => {
    const start = pictureRoom({ ...STREET, pageWidth: 393, wordsEnd: 225 });

    expect(start).toBe(237);
    expect(237 + STREET.needs).toBeLessThanOrEqual(393);
  });

  it.each([
    ["a long line or large text", 393, 260],
    ["a narrow phone", 320, 186],
    ["words not measured yet", 393, null],
  ])("Given %s, then no house and no mascot shows", (_, pageWidth, wordsEnd) => {
    expect(pictureRoom({ ...STREET, pageWidth, wordsEnd })).toBeNull();
  });
});
