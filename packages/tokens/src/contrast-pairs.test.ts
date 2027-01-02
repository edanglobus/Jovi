import { describe, expect, it } from "vitest";
import { readTokenFiles } from "../scripts/read-token-files";
import { checkContrast } from "./contrast";
import { contrastPairs } from "./contrast-pairs";
import { resolveColors } from "./dtcg";

const { semantic } = resolveColors(Object.values(readTokenFiles()));

describe("contrast pairs (AA, CI)", () => {
  it("Given the pairs in contrast-pairs.ts (shape.md Contrast pairs), when the test runs in pnpm test, then every pair meets its bar, and every name in the list is a semantic token", () => {
    expect(contrastPairs.length).toBeGreaterThan(20);
    for (const pair of contrastPairs) {
      expect(Object.keys(semantic)).toContain(pair.foreground);
      expect(Object.keys(semantic)).toContain(pair.background);
    }

    expect(checkContrast(contrastPairs, semantic)).toEqual([]);
  });

  it("Given text/quaternary on bg/page (4.23:1) or bg/selected (3.98:1), when looked up in the pair list, then it is not there (allowed on bg/surface only)", () => {
    const quaternary = contrastPairs.filter((pair) => pair.foreground === "text/quaternary");

    expect(quaternary.map((pair) => pair.background)).toEqual(["bg/surface"]);
    for (const background of ["bg/page", "bg/selected"]) {
      const pair = { foreground: "text/quaternary", background, kind: "text" } as const;
      expect(checkContrast([pair], semantic), background).toHaveLength(1);
    }
  });
  it("Given the contrast pairs (B342), then they hold the avatar tints, the checked box and the input error line, and every pair meets WCAG AA", () => {
    const has = (foreground: string, background: string, kind: "text" | "non-text") =>
      contrastPairs.some(
        (pair) =>
          pair.foreground === foreground && pair.background === background && pair.kind === kind,
      );

    for (const tone of ["success", "warning", "info"]) {
      expect(has(`status/${tone}`, `status/${tone}-bg`, "text"), tone).toBe(true);
    }
    expect(has("text/secondary", "bg/selected", "text")).toBe(true);
    expect(has("fg/brand", "bg/surface", "non-text")).toBe(true);
    expect(has("text/on-action", "fg/brand", "non-text")).toBe(true);
    expect(has("status/danger", "bg/surface", "text")).toBe(true);
    expect(checkContrast(contrastPairs, semantic)).toEqual([]);
  });

  it("Given the contrast pairs, then they hold text/link on bg/brand-subtle, and every pair meets WCAG AA", () => {
    expect(contrastPairs).toContainEqual({
      foreground: "text/link",
      background: "bg/brand-subtle",
      kind: "text",
    });
    expect(checkContrast(contrastPairs, semantic)).toEqual([]);
  });

  it("Given the contrast pairs, then they hold text/primary, text/secondary, text/tertiary, status/danger and status/warning as text on bg/surface, bg/hover and bg/brand-subtle, and every pair meets WCAG AA", () => {
    const foregrounds = [
      "text/primary",
      "text/secondary",
      "text/tertiary",
      "status/danger",
      "status/warning",
    ];
    const wanted = foregrounds.flatMap((foreground) =>
      ["bg/surface", "bg/hover", "bg/brand-subtle"].map((background) => ({
        foreground,
        background,
        kind: "text" as const,
      })),
    );

    expect(checkContrast(wanted, semantic)).toEqual([]);
    expect(contrastPairs).toEqual(expect.arrayContaining(wanted));
    expect(checkContrast(contrastPairs, semantic)).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-23-0012-web-insights (Shared parts). The hexes are the spec's; the
  // names are free, as long as they say the use.
  it("Given the chart colors, then they come from tokens, and text on the tint passes the contrast test", () => {
    const named = (hex: string) =>
      Object.keys(semantic).filter((name) => name.startsWith("chart/") && semantic[name] === hex);

    const kept = named("#5086EE");
    const [tint] = named("#E4EDFF");

    expect(kept).toHaveLength(1);
    expect(tint).toBeDefined();
    for (const foreground of ["text/primary", "text/secondary"]) {
      expect(contrastPairs).toContainEqual({ foreground, background: tint, kind: "text" });
    }
    expect(checkContrast(contrastPairs, semantic)).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4 (Color).
  it("Given the semantic colors, then bg/brand-selected is #EFF4FF and text/link on it meets WCAG AA", () => {
    const pair = {
      foreground: "text/link",
      background: "bg/brand-selected",
      kind: "text",
    } as const;

    expect(semantic["bg/brand-selected"]).toBe("#EFF4FF");
    expect(contrastPairs).toContainEqual(pair);
    expect(checkContrast([pair], semantic)).toEqual([]);
  });
});
