/// <reference types="node" />
import { readFileSync } from "node:fs";
import { contrastRatio, legacy, tokens as v4Tokens } from "@jovi/tokens";
import { describe, expect, it } from "vitest";
import { colors, radius, space, textStyles, tokens, typography } from "./index";

// Every style says Inter here; an iPhone gets "system-ui" (B365). Money numbers are tabular.
const font = "Inter";
const fontStack =
  '-apple-system, BlinkMacSystemFont, "Inter", ui-sans-serif, system-ui, sans-serif';
const tabular = ["tabular-nums"];

describe("shared design tokens", () => {
  it("Given accentFillInk on accentFill, then the contrast meets WCAG AA for text (4.5:1)", () => {
    expect(contrastRatio(colors.accentFillInk, colors.accentFill)).toBeGreaterThanOrEqual(4.5);
  });

  it("Given @jovi/shared, then it exports colors, space, radius, textStyles and typography with the Figma values of 2026-12-12, in Inter with tabular money numbers (B339)", () => {
    const tokens = { colors, space, radius, textStyles, typography };

    expect(tokens).toEqual({
      colors: {
        background: "#F2F2F4",
        surface: "#FFFFFF",
        warm: "#F7F6F3",
        soft: "#EFEEEA",
        separator: "#E3E3E8",
        ink: "#111114",
        inkMuted: "#5E5E66",
        inkFaint: "#8A8A93",
        accent: "#2F5BEA",
        accentSoft: "#E7EDFD",
        accentFill: "#D1E0FF",
        accentFillInk: "#0040C1",
        success: "#1E8E4E",
        successSoft: "#E5F4EA",
        warning: "#B25E00",
        warningSoft: "#FFF1DF",
        danger: "#C8372D",
        dangerSoft: "#FBE9E7",
      },
      space: { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 },
      radius: { sm: 10, md: 14, lg: 20, xl: 28, full: 999 },
      textStyles: {
        largeTitle: {
          fontFamily: font,
          fontSize: 34,
          lineHeight: 40,
          fontWeight: "600",
          letterSpacing: -0.8,
        },
        title1: { fontFamily: font, fontSize: 28, fontWeight: "600" },
        title2: { fontFamily: font, fontSize: 22, fontWeight: "600" },
        headline: { fontFamily: font, fontSize: 17, fontWeight: "600" },
        body: { fontFamily: font, fontSize: 17, fontWeight: "400" },
        callout: {
          fontFamily: font,
          fontSize: 15,
          lineHeight: 20,
          fontWeight: "400",
          letterSpacing: -0.1,
        },
        subhead: { fontFamily: font, fontSize: 14, lineHeight: 18, fontWeight: "500" },
        footnote: { fontFamily: font, fontSize: 13, fontWeight: "400" },
        caption: { fontFamily: font, fontSize: 12, lineHeight: 16, fontWeight: "500" },
        numberXl: { fontFamily: font, fontSize: 40, fontWeight: "600", fontVariant: tabular },
        numberL: { fontFamily: font, fontSize: 24, fontWeight: "600", fontVariant: tabular },
      },
      typography: { fontFamily: fontStack, minSize: 12 },
    });
  });

  it("Given typography, then it is { fontFamily: <the font stack>, minSize: 12 }", () => {
    expect(typography).toEqual({ fontFamily: fontStack, minSize: 12 });
    expect(typography.fontFamily).toBe(tokens.font.sans);
  });

  // @jovi/ui pulls in React Native, which vitest in Node can't load, so its tokens file is read
  // as text: it must re-export the shared tokens and hold no value of its own.
  it("Given @jovi/ui, then space, radius, textStyles and typography are still exported, the same objects @jovi/shared exports (no second copy of a value), and colors only through a hook (B674)", () => {
    const uiTokens = readFileSync(new URL("../../ui/src/tokens.ts", import.meta.url), "utf8");
    const uiIndex = readFileSync(new URL("../../ui/src/index.ts", import.meta.url), "utf8");
    const uiPackage = JSON.parse(
      readFileSync(new URL("../../ui/package.json", import.meta.url), "utf8"),
    ) as { dependencies?: Record<string, string> };

    const reExport = uiTokens.match(/export\s*\{([^}]*)\}\s*from\s*["']@jovi\/shared["']/);
    const names = (reExport?.[1] ?? "").split(",").map((name) => name.trim());
    expect(names).toEqual(
      expect.arrayContaining(["colors", "space", "radius", "textStyles", "typography"]),
    );
    expect(uiTokens).not.toMatch(/#[0-9a-fA-F]{6}/);
    expect(uiTokens).not.toMatch(/fontSize\s*:/);
    expect(uiPackage.dependencies?.["@jovi/shared"]).toBe("workspace:*");
    for (const name of ["space", "radius", "textStyles", "typography", "themed", "useColors"]) {
      expect(uiIndex).toMatch(new RegExp(`\\b${name}\\b`));
    }
    // A fixed color would stay light in Dark.
    expect(uiIndex).not.toMatch(/\bcolors\b/);
  });

  it("Given @jovi/shared, then colors, space, radius, textStyles and typography are the same objects @jovi/tokens exports as legacy (no second copy of a value)", () => {
    expect(colors).toBe(legacy.colors);
    expect(space).toBe(legacy.space);
    expect(radius).toBe(legacy.radius);
    expect(textStyles).toBe(legacy.textStyles);
    expect(typography).toBe(legacy.typography);
    const sharedTokens = readFileSync(new URL("./tokens.ts", import.meta.url), "utf8");
    expect(sharedTokens).not.toMatch(/#[0-9a-fA-F]{6}/);
  });

  it("Given @jovi/shared, then it also exports tokens, the same object as @jovi/tokens", () => {
    expect(tokens).toBe(v4Tokens);
    expect(tokens.color.semantic.text.primary).toBe("#0E1B2B");
  });
});
