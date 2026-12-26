// Spec: agent-os/specs/2026-12-26-1800-more-backgrounds (B780).
import { describe, expect, it } from "vitest";
import { colorsFor } from "../colors-for";
import { contrastRatio } from "../contrast";
import { drawScene, sceneBox, sceneMascots, sceneNeeds, sceneSkies } from "./draw-scene";
import { partsDone, SCENES, type SceneSize } from "./scene";

const SIZES: SceneSize[] = ["wide", "narrow"];
const LOOKS = ["light", "dark"] as const;
const every = SCENES.flatMap((scene) =>
  SIZES.flatMap((size) => LOOKS.map((look) => ({ scene, size, look }))),
);
const DAY = { share: 0.25, hasMascot: true };
const count = (drawing: string, part: string) => drawing.split(part).length - 1;

describe("the scenes", () => {
  it.each(every)("Given $scene, $size in $look, then it is one whole drawing in its box", (one) => {
    const svg = drawScene({ ...one, ...DAY });

    const { width, height, lead } = sceneBox(one.size);
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" .*<\/svg>$/);
    expect(svg).toContain(`width="${width}" height="${height}"`);
    expect(svg).not.toMatch(/NaN|undefined|Infinity/);
    expect(count(svg, "<g")).toBe(count(svg, "</g>"));
    // What must be free is part of the drawing.
    expect(sceneNeeds[one.scene][one.size]).toBeLessThanOrEqual(width - lead);
    // A phone draws it while Today opens: the wide one is the largest.
    expect(svg.length).toBeLessThan(14_000);
  });

  it.each(SCENES)(
    "Given %s, then Light, Dark, the web and the phone each have their own",
    (scene) => {
      const drawings = every
        .filter((one) => one.scene === scene)
        .map((one) => drawScene({ ...one, ...DAY }));

      expect(new Set(drawings).size).toBe(4);
    },
  );

  it("Given the same day, then the drawing is the same each time, so nothing jumps", () => {
    const draw = () => drawScene({ scene: "kites", size: "wide", look: "dark", ...DAY });

    expect(draw()).toBe(draw());
  });

  it.each(every)(
    "Given $scene, $size in $look, then the title and its line can be read on the sky",
    ({ scene, look }) => {
      const { text } = colorsFor(look, scene);

      for (const sky of sceneSkies[scene][look]) {
        expect(contrastRatio(text.primary, sky)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(text.secondary, sky)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});

describe("what changes with the day", () => {
  it.each([
    [0, 3, 0],
    [0.01, 3, 1],
    [0.25, 3, 1],
    [0.7, 3, 2],
    [0.99, 3, 2],
    [1, 3, 3],
  ])("Given %s of the jobs closed, then of %s parts %s are done", (share, parts, done) => {
    expect(partsDone(share, parts)).toBe(done);
  });

  it.each(SIZES)("Given the S road, %s, then a green pin comes with closed jobs", (size) => {
    const green = [0, 0.25, 0.75, 1].map((share) =>
      count(drawScene({ scene: "road", size, look: "light", share, hasMascot: true }), "#12A06E"),
    );

    expect(green).toEqual([0, 1, 2, 3]);
  });

  it.each([
    ["wide", 8, [2, 3, 6, 8]],
    ["narrow", 6, [2, 3, 5, 6]],
  ] as const)(
    "Given Lights on, %s, then two of its %s rooms are always lit, one more with 1 of 4 jobs, and all with none left",
    (size, _rooms, expected) => {
      const lit = [0, 0.25, 0.75, 1].map((share) =>
        count(
          drawScene({ scene: "lights", size, look: "light", share, hasMascot: true }),
          "#FFE7A3",
        ),
      );

      expect(lit).toEqual(expected);
    },
  );
});

// The drawing starts after its lead, 430 on the x of its parts.
const START = 430;
const ROOM = /<rect x="([\d.]+)"[^>]* width="([\d.]+)"[^>]* fill="#FFE7A3"/g;
const GREEN_PIN = /translate\(([\d.]+) [\d.]+\)[^>]*><ellipse[^>]*><path[^>]* fill="#12A06E"/g;

it("Given the first closed job, then what it changes on the web is in the part New job never hides", () => {
  const draw = (scene: "road" | "lights") =>
    drawScene({ scene, size: "wide", look: "light", share: 0.25, hasMascot: true });

  const rooms = [...draw("lights").matchAll(ROOM)].map(([, x, width]) => Number(x) + Number(width));
  const pins = [...draw("road").matchAll(GREEN_PIN)].map(([, x]) => Number(x));

  expect(rooms).toHaveLength(3);
  expect(pins).toHaveLength(1);
  expect(Math.max(...rooms) - START).toBeLessThanOrEqual(sceneNeeds.lights.wide);
  expect(Math.max(...pins) - START).toBeLessThan(sceneNeeds.road.wide);
});

describe("the mascot in a scene", () => {
  it("Given the workshop, when he is there, then the wrench's place is empty; without him it hangs there", () => {
    const [withHim, without] = [true, false].map((hasMascot) =>
      drawScene({ scene: "workshop", size: "wide", look: "light", share: 0, hasMascot }),
    );

    expect(withHim).toContain("stroke-dasharray");
    expect(without).not.toContain("stroke-dasharray");
  });

  it.each(["workshop", "close"] as const)("Given %s, then he stands in the free part", (scene) => {
    for (const size of SIZES) {
      const { start, size: side } = sceneMascots[scene][size];
      const middle = start + side / 2;

      expect(middle).toBeGreaterThan(0);
      expect(middle).toBeLessThan(sceneNeeds[scene][size]);
    }
  });
});

describe("what the phone can read (B782)", () => {
  // `metro.config.js` in apps/mobile leaves the filters out; `<style>` needs another reader.
  const READS =
    "svg g path rect circle ellipse line polyline polygon defs linearGradient radialGradient stop clipPath mask";

  it("Given every drawing, then it has only plain parts, and each color and shape it names is in it", () => {
    for (const one of every) {
      const svg = drawScene({ ...one, ...DAY });

      const tags = new Set([...svg.matchAll(/<([a-zA-Z]+)/g)].map(([, tag]) => tag));
      const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
      const named = [...svg.matchAll(/url\(#([^)]+)\)/g)].map(([, id]) => id);
      expect(READS.split(" ")).toEqual(expect.arrayContaining([...tags]));
      expect(ids).toEqual(expect.arrayContaining(named));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
