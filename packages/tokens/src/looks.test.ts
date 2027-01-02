/// <reference types="node" />
// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode, Values (B671).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readTokenFiles } from "../scripts/read-token-files";
import { toLooksCss, toLooksTs, toThemeCss } from "./build";
import { resolveColors } from "./dtcg";
import {
  type Background,
  checkContrast,
  colorsFor,
  contrastPairs,
  type Look,
  SCENES,
} from "./index";

type Colors = Record<string, string>;

const files = Object.values(readTokenFiles());
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

/** The Servlex look (B894): a step's cell and its words in Light and Dark, and the blue card, the same in both. */
const steps: Record<string, [cell: string, words: string, darkWords: string]> = {
  "needs-tech": ["#C84F0A", "#B84606", "#FF9A5C"],
  waiting: ["#5F6B7D", "#566173", "#A9B3C3"],
  accepted: ["#1D63ED", "#155EEF", "#7FAAFF"],
  "on-the-way": ["#7A4BD8", "#6D3FCB", "#BC9CFF"],
  arrived: ["#0A7A80", "#0A7277", "#5CC9CE"],
  done: ["#1B7F4B", "#17713F", "#62CC93"],
  late: ["#CC2B20", "#C0261C", "#FF8B80"],
};
const stepsOf = (look: Look): Colors => ({
  "step/on": "#FFFFFF",
  ...Object.fromEntries(
    Object.entries(steps).flatMap(([step, [cell, words, darkWords]]) => [
      [`step/${step}`, cell],
      [`step/${step}-text`, look === "dark" ? darkWords : words],
    ]),
  ),
  // A little lighter in Dark, or they fade into the card.
  ...(look === "dark" && { "step/waiting": "#626E80", "step/on-the-way": "#8156DB" }),
});
const day: Colors = {
  "day/from": "#2E58E6",
  "day/middle": "#2C56E4",
  "day/to": "#1D3DC4",
  "day/text": "#FFFFFF",
  "day/soft": "#DCE5FF",
  "day/track": "#FFFFFF4D",
  "day/action": "#FFFFFF",
  "day/action-text": "#1D46D2",
};

const looks: Look[] = ["light", "dark"];
const backgrounds: Background[] = ["clean", "street", "sky", "sand", "sage", "servlex", ...SCENES];
const everyTheme = looks.flatMap((look) =>
  backgrounds.map((background) => ({ look, background, name: `${look} + ${background}` })),
);

// The spec's tables (shape.md), written out so a changed value fails here.
const dark: Colors = {
  "text/primary": "#F3F5F8",
  "text/secondary": "#CBD3DE",
  "text/tertiary": "#A3AFBF",
  "text/quaternary": "#93A0B2",
  "text/disabled": "#66758A",
  "text/on-action": "#0E1B2B",
  "text/on-mascot": "#0E1B2B",
  "text/link": "#8DB3FF",
  "text/placeholder": "#66758A",
  "bg/page": "#0B1420",
  "bg/surface": "#152132",
  "bg/card": "#152132",
  "bg/hover": "#1A283B",
  "bg/selected": "#1C2A3D",
  "bg/brand-subtle": "#182A47",
  "bg/brand-selected": "#1C3358",
  "bg/mascot": "#FFC83D",
  "border/default": "#2A3A4F",
  "border/strong": "#45566D",
  "border/brand": "#4F7BD9",
  "border/focus": "#5086EE",
  "action/primary": "#8DB3FF",
  "action/primary-hover": "#A9C6FF",
  "action/destructive": "#FF9A90",
  "action/destructive-pressed": "#FFB4AC",
  "focus/ring": "#8DB3FF52",
  "money/positive": "#5FD3A0",
  "status/success": "#5FD3A0",
  "status/warning": "#F7AE68",
  "status/danger": "#FF9A90",
  "status/info": "#8DB3FF",
  "status/neutral": "#CBD3DE",
  "status/success-bg": "#12352B",
  "status/warning-bg": "#3A2A17",
  "status/danger-bg": "#3E2023",
  "status/info-bg": "#1C3358",
  "fg/brand": "#8DB3FF",
  "fg/icon": "#93A0B2",
  "fg/live": "#5FD3A0",
  "chart/card-tint": "#182C4D",
  "chart/kept": "#3A69C8",
  "chart/light": "#2B4C8C",
  "chart/stripe": "#4F7BD9",
  "chart/parts": "#45566D",
  "chart/none": "#1C2A3D",
  "chart/busy-2": "#21396A",
  "chart/busy-3": "#2B4C8C",
  "chart/busy-4": "#355DB0",
  "chart/late": "#F7AE68",
  "chart/best": "#A9C6FF",
  ...stepsOf("dark"),
  ...day,
};

function changes(
  top: string,
  page: string,
  selected: string,
  hover: string,
  border: string,
  surface?: string,
): Colors {
  return {
    "bg/top": top,
    "bg/page": page,
    "bg/selected": selected,
    "bg/hover": hover,
    "border/default": border,
    ...(surface && { "bg/surface": surface, "bg/card": surface }),
  };
}

/** A drawing behind the page: 92% of the surface, so a little of it shows through a card. */
const SEE_THROUGH: Background[] = [
  "street",
  "road",
  "workshop",
  "town",
  "lights",
  "kites",
  "close",
];
const cardOn = (background: Background, surface: string): Colors =>
  SEE_THROUGH.includes(background) ? { "bg/card": `${surface}EB` } : {};

const skyLight = changes("#CFE0FF", "#F4F7FC", "#EBF1FA", "#F4F7FC", "#DCE4F0");
const skyDark = changes("#1B3A73", "#0B1424", "#1C2B44", "#1A2840", "#2A3B56");
// Clean has no color of its own at the top: the page color.
const backgroundChanges: Record<Look, Record<Background, Colors>> = {
  light: {
    clean: { "bg/top": "#F7F6F3" },
    street: skyLight,
    sky: skyLight,
    sand: changes("#F6DEB8", "#FBF6EE", "#F6EEE1", "#FBF6EE", "#EADFCD"),
    sage: changes("#CBE5D5", "#F3F8F4", "#E9F2EC", "#F3F8F4", "#D9E6DD"),
    road: changes("#BFE3FF", "#F3F9F5", "#E7F3EC", "#F3F9F5", "#D5E6DC"),
    workshop: changes("#FFD8C0", "#FDF7F3", "#F9ECE4", "#FDF7F3", "#EFDDD2"),
    town: changes("#D5CCFF", "#F8F6FD", "#EFEBFA", "#F8F6FD", "#E2DCF1"),
    lights: changes("#B4E6E4", "#F2F9F9", "#E5F2F2", "#F2F9F9", "#D3E5E5"),
    kites: changes("#A9D0FF", "#F3F8FE", "#E7F0FB", "#F3F8FE", "#D6E3F3"),
    close: changes("#FFDD7E", "#FFFBF0", "#FBF3DD", "#FFFBF0", "#EEE3C6"),
    // The Servlex look with no background picked (B894). No color of its own at the top.
    servlex: {
      ...changes("#F2F3F7", "#F2F3F7", "#ECEDF2", "#F7F8FA", "#E6E7EC"),
      "text/primary": "#111318",
      "text/secondary": "#3F434C",
      "text/tertiary": "#60656F",
      "bg/brand-selected": "#E8F0FF",
      // B913: the quiet parts of a chart, cool gray.
      "chart/parts": "#C9CDD8",
      "chart/none": "#E6E7EC",
    },
  },
  dark: {
    clean: { "bg/top": "#0B1420" },
    street: skyDark,
    sky: skyDark,
    sand: changes("#4A3820", "#14130F", "#2A2722", "#262420", "#3B372F", "#201E1A"),
    sage: changes("#1D4636", "#0C1613", "#1D2D28", "#1A2925", "#2B3D37", "#16231F"),
    road: changes("#17405A", "#0A1519", "#1A2B30", "#17272C", "#293D43", "#142227"),
    workshop: changes("#4A2A1E", "#16100E", "#2E2421", "#29201D", "#40332E", "#221A18"),
    town: changes("#3B2A70", "#0F0C1C", "#272139", "#221C33", "#393150", "#1B172B"),
    lights: changes("#0F3B44", "#081518", "#182B2F", "#16282C", "#273D42", "#112226"),
    kites: changes("#1B2A66", "#0A0F22", "#1B2342", "#18203D", "#2B3455", "#141B35"),
    close: changes("#1E3F9E", "#0A1228", "#1A264A", "#182243", "#2A3860", "#131D3B"),
    servlex: {
      ...changes("#000000", "#000000", "#2A2D34", "#22252B", "#2C2F36", "#1A1C21"),
      "text/primary": "#F4F5F7",
      "text/secondary": "#CDD1D9",
      "text/tertiary": "#A2A7B2",
      "bg/brand-selected": "#1B2A48",
      "border/strong": "#4A4F5A",
      "chart/parts": "#4A4F5A",
      "chart/none": "#2A2D34",
    },
  },
};

/** `--color-<group>-<name>` values of a CSS text or block, by variable name. */
function colorVars(css: string): Colors {
  return Object.fromEntries(
    [...css.matchAll(/(--color-[a-z0-9-]+):\s*(#[0-9A-F]+);/g)].map((m) => [m[1], m[2]]),
  );
}

const varName = (name: string) => `--color-${name.replace("/", "-")}`;

/** theme.css before this spec: the look and background everybody has now (the blue main button is newer: spec
 * 2026-12-27-0140). */
const before = read("./theme-before-dark.txt");

/** What each semantic color must be, by its Figma-style name. */
function expected(look: Look, background: Background): Colors {
  const vars = colorVars(before);
  const light = Object.fromEntries(
    Object.keys(dark).map((name) => [name, vars[varName(name)] ?? ""]),
  );
  const base =
    look === "dark"
      ? dark
      : {
          ...light,
          "text/on-mascot": "#0E1B2B",
          "bg/card": "#FFFFFF",
          "fg/live": "#12A36E",
          ...stepsOf("light"),
          ...day,
        };
  const colors: Colors = { ...base, ...backgroundChanges[look][background] };
  return { ...colors, ...cardOn(background, colors["bg/surface"] ?? "") };
}

/** colorsFor's { text: { onAction } } as { "text/on-action" }. */
function flat(colors: ReturnType<typeof colorsFor>): Colors {
  return Object.fromEntries(
    Object.entries(colors).flatMap(([group, names]) =>
      Object.entries(names).map(([name, hex]) => [
        `${group}/${name.replace(/([a-z])([A-Z0-9])/g, "$1-$2").toLowerCase()}`,
        hex,
      ]),
    ),
  );
}

/** The variables on `<html data-look data-background>`: a selector with more attributes wins, then the later one. */
function cascade(css: string, look: Look, background: Background): Colors {
  const matching = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(
    ([, selectors = "", body = ""]) =>
      selectors
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .split(",")
        .map((selector) => [...selector.matchAll(/\[data-(look|background)="([a-z]+)"\]/g)])
        .filter((attributes) =>
          attributes.every(([, name, value]) => value === (name === "look" ? look : background)),
        )
        .map((attributes) => ({ weight: attributes.length, vars: colorVars(body) })),
  );
  return Object.assign({}, ...matching.sort((a, b) => a.weight - b.weight).map((m) => m.vars));
}

describe("looks and backgrounds", () => {
  it("Given Dark and Clean, when a color is asked, then every semantic color has the spec's dark value", () => {
    const colors = flat(colorsFor("dark", "clean"));

    expect(colors).toEqual(expected("dark", "clean"));
    expect(Object.keys(resolveColors(files).semantic).sort()).toEqual(Object.keys(dark).sort());
  });

  it.each(everyTheme)(
    "Given $name, when the phone asks its colors, then only the page, selected, hover, border and top colors follow the background (Sand, Sage and the scenes in Dark: also the surface)",
    ({ look, background }) => {
      const colors = flat(colorsFor(look, background));

      expect(colors).toEqual(expected(look, background));
    },
  );

  it.each(everyTheme)(
    "Given $name on <html>, when the web reads theme.css and then looks.css, then each variable is the color the phone gets",
    ({ look, background }) => {
      const css = `${toThemeCss(files)}\n${toLooksCss(files)}`;

      const vars = cascade(css, look, background);

      const { "bg/top": top, ...colors } = expected(look, background);
      for (const [name, hex] of Object.entries(colors)) {
        expect(vars[varName(name)], name).toBe(hex);
      }
      // Clean and the Servlex look set no top color: the web falls back to the page color.
      const hasTop = background !== "clean" && background !== "servlex";
      expect(vars["--color-bg-top"]).toBe(hasTop ? top : undefined);
    },
  );

  it.each(everyTheme)(
    "Given $name, when the contrast check runs, then every pair in contrast-pairs.ts passes",
    ({ look, background }) => {
      const colors = flat(colorsFor(look, background));

      expect(checkContrast(contrastPairs, colors)).toEqual([]);
    },
  );

  it("Given bg/mascot stays yellow in Dark, then the words on it are text/on-mascot in contrast-pairs.ts, not text/primary", () => {
    const onMascot = contrastPairs.filter((pair) => pair.background === "bg/mascot");

    expect(onMascot).toEqual([
      { foreground: "text/on-mascot", background: "bg/mascot", kind: "text" },
    ]);
  });

  it("Given a semantic color with no dark value, when the tokens are made, then it fails and names the color", () => {
    const newColor = {
      semantic: { $type: "color", bg: { "new-box": { $value: "{primitive.white}" } } },
    };

    expect(() => toLooksCss([...files, newColor])).toThrow(/bg\/new-box/);
  });

  it("Given Light and Clean, when the tokens are made, then theme.css is the same, byte for byte, as before this spec, next to new colors only", () => {
    const oldLines = new Set(before.split("\n"));

    const kept = toThemeCss(files)
      .split("\n")
      .filter((line) => oldLines.has(line))
      .join("\n");

    expect(kept).toBe(before);
    expect(resolveColors(files).semantic["text/on-mascot"]).toBe("#0E1B2B");
  });

  it("Given the committed looks.css, then @jovi/tokens/looks.css opens it and it equals the writer's output exactly", () => {
    const { exports } = JSON.parse(read("../package.json"));

    expect(exports["./looks.css"]).toBe("./src/looks.css");
    expect(read("./looks.css")).toBe(toLooksCss(files));
  });

  it("Given the committed looks.ts, then it equals the writer's output exactly", () => {
    expect(read("./looks.ts")).toBe(toLooksTs(files));
  });
});

// The web in Dark (B672): a box marked data-look="light" is light inside a dark page.
describe("the light look in looks.css (B672)", () => {
  const rules = [...toLooksCss(files).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
    ([, selector = "", body = ""]) => ({
      selector: selector.replace(/\/\*[\s\S]*?\*\//g, "").trim(),
      vars: colorVars(body),
    }),
  );
  const lightRule = rules.find(({ selector }) => selector === '[data-look="light"]');

  it('Given a receipt marked `data-look="light"` in a dark page, then every semantic color has its value of theme.css again', () => {
    const { "bg/top": _top, ...light } = expected("light", "clean");

    const vars = lightRule?.vars;

    expect(vars).toEqual(
      Object.fromEntries(Object.entries(light).map(([name, hex]) => [varName(name), hex])),
    );
  });

  it("Given looks.css, then the light block comes first, so a background still wins in Light", () => {
    const order = rules.map(({ selector }) => selector);

    expect(order.slice(0, 2)).toEqual(['[data-look="light"]', '[data-look="dark"]']);
    expect(order).toContain('[data-background="sand"]');
  });

  it.each([
    ["status/danger", "status/danger-bg"],
    ["text/tertiary", "bg/brand-selected"],
  ])(
    "Given Dark on the web, when the old names show %s on %s, then the pair is in contrast-pairs.ts, so no word is unreadable",
    (foreground, background) => {
      expect(contrastPairs).toContainEqual({ foreground, background, kind: "text" });
    },
  );
});
