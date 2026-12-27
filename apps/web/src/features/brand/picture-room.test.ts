// Specs: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background, B673; the numbers: b673.md)
// and 2026-12-26-1800-more-backgrounds (B781).
// Where the houses start on Today: beside the words, or under them when they and the mascot have no room
// there (2026-12-27-1700-after-release-fixes). All in px from the start of `<main>`.
import { describe, expect, it } from "vitest";
import { pictureRoom, roomUnder } from "./picture-room";

const WIDE = { width: 750, needs: 290, pageWidth: 1200, wordsEnd: 300, buttonsStart: 1010 };

/** Where it starts beside the words, or that it stands under them. */
const startOf = (page: Parameters<typeof pictureRoom>[0]) => {
  const place = pictureRoom(page);
  return place?.under ? "under" : (place?.start ?? null);
};

describe("room for the street (B673)", () => {
  it("Given short words on a wide page, then the houses start 750 px before the page's end", () => {
    const start = startOf(WIDE);

    expect(start).toBe(450);
  });

  it("Given a long line under the title, then the houses start 24 px after it, so the words are never over houses", () => {
    const starts = [425, 426, 427, 600].map((wordsEnd) => startOf({ ...WIDE, wordsEnd }));

    expect(starts).toEqual([450, 450, 451, 624]);
  });

  it("Given large text or a longer line that takes his place, then the houses and the mascot both go under the words", () => {
    // His place is 290 px from the first house: 696 + 24 + 290 is where New job starts.
    const starts = [696, 697, 1000, 1300].map((wordsEnd) => startOf({ ...WIDE, wordsEnd }));

    expect(starts).toEqual([720, "under", "under", "under"]);
  });

  it("Given New job stands in his place and the words leave no room before it, then both go under the words", () => {
    const starts = [740, 739].map((buttonsStart) =>
      startOf({ ...WIDE, wordsEnd: 426, buttonsStart }),
    );

    expect(starts).toEqual([450, "under"]);
  });

  it("Given a narrow page, then the houses start after the words, and below 600 px they always stand under them", () => {
    const words = { ...WIDE, wordsEnd: 200, buttonsStart: 590 };

    const starts = [700, 600, 599, 390].map((pageWidth) => startOf({ ...words, pageWidth }));

    expect(starts).toEqual([224, 224, "under", "under"]);
  });

  it("Given the words are not measured yet, then there is only the sky", () => {
    expect(startOf({ ...WIDE, wordsEnd: 0 })).toBeNull();
  });
});

describe("room for a scene (B781)", () => {
  const SCENE = { width: 746, needs: 340, wants: 500, wordsEnd: 330, buttonsStart: 826 };

  it("Given a usual laptop, then it starts after the words and New job may stand over its rest", () => {
    expect(pictureRoom({ ...SCENE, pageWidth: 1016 })).toEqual({ start: 354, isShort: false });
  });

  it("Given a very wide page, then it moves to before New job, and its end fades out", () => {
    const page = { ...SCENE, pageWidth: 1656, wordsEnd: 533, buttonsStart: 1259 };

    expect(pictureRoom(page)).toEqual({ start: 759, isShort: true });
  });

  it("Given no room for its main part, then it stands under the words, whole", () => {
    const places = [462, 463].map((wordsEnd) =>
      pictureRoom({ ...SCENE, pageWidth: 1016, wordsEnd }),
    );

    expect(places).toEqual([
      { start: 486, isShort: false },
      { start: 270, isShort: false, under: 1 },
    ]);
  });

  it("Given a phone, then its main part is as wide as the page, and the first card starts under it", () => {
    const places = [390, 320].map((pageWidth) => pictureRoom({ ...SCENE, needs: 430, pageWidth }));

    expect(places.map((place) => place?.start)).toEqual([0, 0]);
    expect(places.map((place) => 430 * (place?.under ?? 0))).toEqual([390, 320]);
    // 134 px high at its full size, and 8 px from the words.
    expect(places.map(roomUnder)).toEqual([130, 108]);
  });

  it("Given it stands beside the words or is not measured, then it takes no room", () => {
    const beside = pictureRoom({ ...SCENE, pageWidth: 1016 });

    expect([roomUnder(beside), roomUnder(null)]).toEqual([0, 0]);
  });
});
