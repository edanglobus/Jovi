// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background): the words are never over
// houses or the mascot.
import { describe, expect, it } from "vitest";
import { pictureRoom, roomUnder } from "./picture-room";

/** The street's own sizes. */
const STREET = { width: 184, needs: 152, under: 184 };

describe("room for a picture beside the title", () => {
  it("Given a usual phone and a short line, then the last house stands at the screen's end, as designed", () => {
    expect(pictureRoom({ ...STREET, pageWidth: 393, wordsEnd: 186 })).toEqual({
      isUnder: false,
      start: 209,
    });
  });

  it("Given a longer line, then the houses start after it and he is whole on the screen", () => {
    const start = pictureRoom({ ...STREET, pageWidth: 393, wordsEnd: 225 });

    expect(start).toEqual({ isUnder: false, start: 237 });
    expect(237 + STREET.needs).toBeLessThanOrEqual(393);
  });

  it.each([
    ["a long line or large text", 393, 260],
    ["a narrow phone", 320, 186],
    ["the greeting with a name", 393, 372],
  ])("Given %s, then the street stands whole under the words", (_, pageWidth, wordsEnd) => {
    const place = pictureRoom({ ...STREET, pageWidth, wordsEnd });

    expect(place).toEqual({ isUnder: true, scale: 1 });
    expect(roomUnder(place, 110)).toBe(118);
  });

  it("Given a drawing wider than the phone, then it is so small that its main part fits", () => {
    const place = pictureRoom({ ...STREET, under: 430, pageWidth: 387, wordsEnd: 300 });

    expect(place).toEqual({ isUnder: true, scale: 0.9 });
  });

  it("Given words not measured yet, or room beside them, then nothing is drawn under them", () => {
    const beside = pictureRoom({ ...STREET, pageWidth: 393, wordsEnd: 186 });

    expect(pictureRoom({ ...STREET, pageWidth: 393, wordsEnd: null })).toBeNull();
    expect([roomUnder(beside, 110), roomUnder(null, 110)]).toEqual([0, 0]);
  });
});
