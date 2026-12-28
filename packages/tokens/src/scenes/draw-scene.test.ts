// Specs: agent-os/specs/2026-12-26-1800-more-backgrounds (B780), 2026-12-28-1000-full-page-backgrounds.
import { describe, expect, it } from "vitest";
import { colorsFor } from "../colors-for";
import { contrastRatio } from "../contrast";
import { streetColors } from "../street-colors";
import { drawScene, sceneBox, sceneGrounds, sceneMascots, sceneSkies } from "./draw-scene";
import { partsDone, SCENES, type Scene, type SceneSize } from "./scene";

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

    const { width, height } = sceneBox(one.size);
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" .*<\/svg>$/);
    expect(svg).toContain(`width="${width}" height="${height}"`);
    expect(svg).not.toMatch(/NaN|undefined|Infinity/);
    expect(count(svg, "<g")).toBe(count(svg, "</g>"));
    // A phone draws it while a page opens: the wide one is the largest.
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

/** `part` of the first color over the second. */
const over = (first: string, second: string, part: number) =>
  `#${[1, 3, 5]
    .map((at) => {
      const [a, b] = [first, second].map((hex) => Number.parseInt(hex.slice(at, at + 2), 16));
      return Math.round((a ?? 0) * part + (b ?? 0) * (1 - part))
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
/** Of the mascot, a picture: his blues, his ink and his eyes. */
const MASCOT_COLORS = ["#1A36B8", "#2F5BEA", "#0E1B2B", "#FFFFFF"];

describe("words on a card over a drawing", () => {
  const worstOn = (look: "light" | "dark", background: Scene | "street", behind: Set<string>) => {
    const { bg, text, status, money } = colorsFor(look, background);
    const words = [
      text.primary,
      text.secondary,
      text.tertiary,
      text.link,
      status.warning,
      status.danger,
      money.positive,
    ];
    const solid = Number.parseInt(bg.card.slice(7), 16) / 255;
    expect(solid).toBeLessThan(1);
    return Math.min(
      ...[...behind].flatMap((color) =>
        words.map((word) => contrastRatio(word, over(bg.card, color, solid))),
      ),
    );
  };

  it.each([
    ["morning", "light"],
    ["evening", "light"],
    ["night", "dark"],
  ] as const)(
    "Given the street in the %s, then every word on a card passes AA over each of its colors",
    (sky, look) => {
      const colors = JSON.stringify(streetColors[sky]).match(/#[0-9A-Fa-f]{6}/g) ?? [];

      expect(
        worstOn(look, "street", new Set([...colors, ...MASCOT_COLORS])),
      ).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(SCENES.flatMap((scene) => LOOKS.map((look) => ({ scene, look }))))(
    "Given $scene in $look, then every word on a card passes AA over each of its colors",
    ({ scene, look }) => {
      const drawn = SIZES.flatMap((size) => {
        const svg = drawScene({ scene, size, look, share: 1, hasMascot: true });
        return [...svg.matchAll(/#[0-9A-Fa-f]{6}/g)].map(([hex]) => hex);
      });
      const behind = new Set([
        ...drawn,
        ...MASCOT_COLORS,
        ...sceneSkies[scene][look],
        sceneGrounds[scene][look],
      ]);

      expect(worstOn(look, scene, behind)).toBeGreaterThanOrEqual(4.5);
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

/** The page's end, on the x of the web's drawing. */
const END = 1176;
const ROOM = /<rect x="([\d.]+)"[^>]* width="([\d.]+)"[^>]* fill="#FFE7A3"/g;
const GREEN_PIN = /translate\(([\d.]+) [\d.]+\)[^>]*><ellipse[^>]*><path[^>]* fill="#12A06E"/g;

it("Given the first closed job, then what it changes on the web is whole on the page", () => {
  const draw = (scene: "road" | "lights") =>
    drawScene({ scene, size: "wide", look: "light", share: 0.25, hasMascot: true });

  const rooms = [...draw("lights").matchAll(ROOM)].map(([, x, width]) => Number(x) + Number(width));
  const pins = [...draw("road").matchAll(GREEN_PIN)].map(([, x]) => Number(x));

  expect(rooms).toHaveLength(3);
  expect(pins).toHaveLength(1);
  expect(Math.max(...rooms)).toBeLessThan(END);
  expect(Math.max(...pins)).toBeLessThan(END);
});

describe("the mascot in a scene", () => {
  it("Given the workshop, when he is there, then the wrench's place is empty; without him it hangs there", () => {
    const [withHim, without] = [true, false].map((hasMascot) =>
      drawScene({ scene: "workshop", size: "wide", look: "light", share: 0, hasMascot }),
    );

    expect(withHim).toContain("stroke-dasharray");
    expect(without).not.toContain("stroke-dasharray");
  });

  it.each(["workshop", "close"] as const)("Given %s, then he stands on the page", (scene) => {
    for (const size of SIZES) {
      const { start, size: side } = sceneMascots[scene][size];
      const middle = start + side / 2;
      const { width, lead } = sceneBox(size);

      expect(middle).toBeGreaterThan(0);
      expect(middle).toBeLessThan(width - lead);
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
