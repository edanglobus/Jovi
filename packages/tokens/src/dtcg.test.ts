import { describe, expect, it } from "vitest";
import { readTokenFiles } from "../scripts/read-token-files";
import { flattenTokens, resolveColors } from "./dtcg";

const files = readTokenFiles();
const allowedTypes = ["color", "dimension", "number", "fontFamily", "fontWeight", "typography"];

/** Every `{a.b.c}` alias inside a value, however deep. */
function aliasesIn(value: unknown): string[] {
  if (typeof value === "string") return [...value.matchAll(/\{([^}]+)\}/g)].map((m) => m[1] ?? "");
  if (Array.isArray(value)) return value.flatMap(aliasesIn);
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(aliasesIn);
  return [];
}

describe("DTCG source", () => {
  it("Given every file in packages/tokens/src/json/, when it is read, then each token has a $value and a $type (own or from its group) of color, dimension, number, fontFamily, fontWeight or typography, and every {alias} points to a token that exists", () => {
    expect(Object.keys(files).sort()).toEqual([
      "color.tokens.json",
      "radius-space.tokens.json",
      "type.tokens.json",
    ]);
    const tokens = flattenTokens(Object.values(files));

    expect(tokens.size).toBeGreaterThan(40);
    for (const [path, token] of tokens) {
      expect(token.value, path).toBeDefined();
      expect(allowedTypes, path).toContain(token.type);
      for (const alias of aliasesIn(token.value)) {
        expect(tokens.has(alias), `${path} -> {${alias}}`).toBe(true);
      }
    }
  });

  it("Given the primitive colors, when read, then brand, gray, success, warning and error hold exactly the hex values of the shape.md table (uppercase #RRGGBB)", () => {
    const { primitive } = resolveColors(Object.values(files));

    expect(primitive).toEqual({
      "brand/25": "#F5F8FF",
      "brand/50": "#EFF4FF",
      "brand/100": "#D1E0FF",
      "brand/200": "#B2CCFF",
      "brand/300": "#84ADFF",
      "brand/500": "#2970FF",
      "brand/600": "#155EEF",
      "brand/700": "#004EEB",
      "brand/800": "#0040C1",
      // B460, the charts of Insights.
      "chart-blue/50": "#E4EDFF",
      "chart-blue/100": "#CADCFF",
      "chart-blue/200": "#BBD2FC",
      "chart-blue/300": "#A3C2FB",
      "chart-blue/400": "#7AA6F5",
      "chart-blue/500": "#5086EE",
      "gray/25": "#FBFAF8",
      "gray/50": "#F7F6F3",
      "gray/100": "#F1EFEA",
      "gray/200": "#E6E3DC",
      "gray/300": "#D6D2C9",
      "gray/400": "#9A9FA8",
      "gray/500": "#6F7682",
      "gray/600": "#5A6270",
      "gray/700": "#3B4350",
      "gray/800": "#1B2B40",
      "gray/900": "#0E1B2B",
      "success/50": "#ECFDF3",
      "success/500": "#12A36E",
      "success/700": "#0B7A55",
      // B894, the Servlex look: 600 a step's cell, 700 its words; deep-blue the blue card.
      "azure/600": "#1D63ED",
      "azure/700": "#155EEF",
      "deep-blue/100": "#DCE5FF",
      "deep-blue/500": "#2E58E6",
      "deep-blue/600": "#2C56E4",
      "deep-blue/700": "#1D46D2",
      "deep-blue/800": "#1D3DC4",
      "green/600": "#1B7F4B",
      "green/700": "#17713F",
      "orange/600": "#C84F0A",
      "orange/700": "#B84606",
      "purple/600": "#7A4BD8",
      "purple/700": "#6D3FCB",
      "red/600": "#CC2B20",
      "red/700": "#C0261C",
      "slate/600": "#5F6B7D",
      "slate/700": "#566173",
      "teal/600": "#0A7A80",
      "teal/700": "#0A7277",
      "white-30": "#FFFFFF4D",
      "sunny/400": "#FFC83D",
      "warning/50": "#FFFAEB",
      "warning/500": "#D9822B",
      "warning/700": "#B54708",
      "error/50": "#FEF3F2",
      "error/500": "#D14343",
      "error/600": "#D92D20",
      "error/700": "#B42318",
      white: "#FFFFFF",
    });
  });

  it("Given a semantic color, when read, then it is an alias to a primitive, never a raw hex (except focus/ring, brand/600 at 24% as #155EEF3D)", () => {
    const tokens = flattenTokens(Object.values(files));
    const semantic = [...tokens].filter(([path]) => path.startsWith("semantic."));

    expect(semantic.length).toBeGreaterThan(20);
    for (const [path, token] of semantic) {
      if (path === "semantic.focus.ring") {
        expect(resolveColors(Object.values(files)).semantic["focus/ring"]).toBe("#155EEF3D");
        continue;
      }
      expect(token.value, path).toMatch(/^\{primitive\.[^}]+\}$/);
    }
  });

  it("Given the Figma variable export of node 288:230, when the semantic colors are resolved, then text/primary #0E1B2B, text/secondary #3B4350, text/tertiary #5A6270, text/quaternary #6F7682, bg/surface #FFFFFF and border/default #E6E3DC", () => {
    const { semantic } = resolveColors(Object.values(files));

    expect(semantic).toMatchObject({
      "text/primary": "#0E1B2B",
      "text/secondary": "#3B4350",
      "text/tertiary": "#5A6270",
      "text/quaternary": "#6F7682",
      "bg/surface": "#FFFFFF",
      "border/default": "#E6E3DC",
    });
  });
  it("Given the Figma variables of node 287:36, when the semantic colors are resolved, then border/strong #D6D2C9, border/brand #84ADFF, fg/brand #155EEF, fg/icon #6F7682, text/placeholder #9A9FA8 and status/info-bg #EFF4FF", () => {
    const { semantic } = resolveColors(Object.values(files));

    expect(semantic).toMatchObject({
      "border/strong": "#D6D2C9",
      "border/brand": "#84ADFF",
      "fg/brand": "#155EEF",
      "fg/icon": "#6F7682",
      "text/placeholder": "#9A9FA8",
      "status/info-bg": "#EFF4FF",
    });
  });

  it("Given the semantic colors, then bg/brand-subtle is #F5F8FF and bg/hover is still #F7F6F3", () => {
    const { semantic } = resolveColors(Object.values(files));

    expect(semantic).toMatchObject({ "bg/brand-subtle": "#F5F8FF", "bg/hover": "#F7F6F3" });
  });
});
