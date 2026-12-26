// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background, B673; the numbers: b673.md).
// Where the houses start on Today, or null when they and the mascot have no room and only the sky
// stays. All in px from the start of `<main>`.
import { describe, expect, it } from "vitest";
import { streetRoom } from "./street-room";

const WIDE = { pageWidth: 1200, wordsEnd: 300, buttonsStart: 1010 };

describe("room for the street (B673)", () => {
  it("Given short words on a wide page, then the houses start 750 px before the page's end", () => {
    const start = streetRoom(WIDE);

    expect(start).toBe(450);
  });

  it("Given a long line under the title, then the houses start 24 px after it, so the words are never over houses", () => {
    const starts = [425, 426, 427, 600].map((wordsEnd) => streetRoom({ ...WIDE, wordsEnd }));

    expect(starts).toEqual([450, 450, 451, 624]);
  });

  it("Given large text or a longer line that takes his place, then the houses and the mascot both go", () => {
    // His place is 290 px from the first house: 696 + 24 + 290 is where New job starts.
    const starts = [696, 697, 1000, 1300].map((wordsEnd) => streetRoom({ ...WIDE, wordsEnd }));

    expect(starts).toEqual([720, null, null, null]);
  });

  it("Given New job stands in his place, then the houses and the mascot both go", () => {
    const starts = [740, 739].map((buttonsStart) => streetRoom({ ...WIDE, buttonsStart }));

    expect(starts).toEqual([450, null]);
  });

  it("Given a narrow page, then the houses start after the words, and under 600 px there is only the sky", () => {
    const words = { wordsEnd: 200, buttonsStart: 590 };

    const starts = [700, 600, 599, 390].map((pageWidth) => streetRoom({ ...words, pageWidth }));

    expect(starts).toEqual([224, 224, null, null]);
  });

  it("Given the words are not measured yet, then there is only the sky", () => {
    expect(streetRoom({ ...WIDE, wordsEnd: 0 })).toBeNull();
  });
});
