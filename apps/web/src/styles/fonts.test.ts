/// <reference types="node" />
// Specs: agent-os/specs/2026-12-22-0400-inter-font (B339) and 2026-12-24-0142-system-font (B365).
// Inter is self-hosted: one variable Latin file in public/fonts, declared in fonts.css with swap.
// Apple devices show their own font and never download it.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { tokens } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { INTER_FILE, INTER_URL } from "./fonts";

const webRoot = fileURLToPath(new URL("../..", import.meta.url));
const read = (path: string) => readFileSync(join(webRoot, path), "utf8");
const packageDir = join(
  createRequire(join(webRoot, "package.json")).resolve("@fontsource-variable/inter/package.json"),
  "..",
);
// Without comments, so a rule's selectors start at its first selector.
const fontsCss = () => read("src/styles/fonts.css").replace(/\/\*[\s\S]*?\*\//g, "");
// "U+0000-00FF, U+0131" in any spacing, as a list.
const ranges = (value: string | undefined) => (value ?? "").split(",").map((part) => part.trim());
const fontFaces = () => fontsCss().match(/@font-face\s*\{[^}]*\}/g) ?? [];
// Every weight the v4 type scale uses (400, 500, 600, 700).
const v4Weights = [...new Set(Object.values(tokens.text).map((style) => Number(style.fontWeight)))];

describe("Inter on the web", () => {
  it("Given apps/web/public/fonts/inter-latin-wght-normal.woff2, then it equals the file of the same name in @fontsource-variable/inter byte for byte, and the OFL license sits next to it", () => {
    const committed = readFileSync(join(webRoot, "public", INTER_URL));
    const fromPackage = readFileSync(join(packageDir, "files", INTER_FILE));

    expect(INTER_URL).toBe(`/fonts/${INTER_FILE}`);
    expect(committed.equals(fromPackage)).toBe(true);
    expect(existsSync(join(webRoot, "public/fonts/OFL.txt"))).toBe(true);
    expect(read("public/fonts/OFL.txt")).toContain("SIL OPEN FONT LICENSE Version 1.1");
  });

  it("Given apps/web/index.html, then it has no font preload, so an Apple device never downloads Inter", () => {
    const html = read("index.html");

    const links = html.match(/<link\b[^>]*>/g) ?? [];

    expect(links.length).toBeGreaterThan(0);
    expect(links.filter((link) => /preload|prefetch|as="font"/.test(link))).toEqual([]);
    expect(html).not.toContain(INTER_FILE);
  });

  it("Given apps/web/index.html, then #root holds one word that is hidden (visibility: hidden, aria-hidden) and set in var(--font-family), so other devices ask for Inter before the script runs", () => {
    // The deploy checks look for this exact opening tag.
    const inside = read("index.html").match(/<div id="root">([\s\S]*?)<\/div>/)?.[1] ?? "";

    const [, attributes = "", word = ""] =
      inside.trim().match(/^<(?:span|p)\b([^>]*)>([^<]*)<\/(?:span|p)>$/) ?? [];

    expect(word.trim()).toMatch(/^[A-Za-z]+$/);
    expect(attributes).toContain('aria-hidden="true"');
    expect(attributes).toMatch(/style="[^"]*visibility:\s*hidden/);
    expect(attributes).toMatch(/style="[^"]*font-family:\s*var\(--font-family\)/);
    // The browser downloads no font for text it does not lay out.
    expect(attributes).not.toMatch(/display:\s*none|\shidden(?:\s|=|$)/);
  });

  it('Given src/styles/fonts.css, then it has one @font-face for family "Inter" whose src is the self-hosted file, with font-display: swap, a weight range that holds every weight of the v4 type scale (tokens.text), and the package\'s Latin unicode-range', () => {
    const faces = fontFaces();
    const face = faces[0] ?? "";
    const range = face.match(/font-weight:\s*(\d+)\s+(\d+)\s*;/);
    const packageCss = readFileSync(join(packageDir, "wght.css"), "utf8");
    const latin = packageCss.match(/inter-latin-wght-normal \*\/\s*@font-face\s*\{[^}]*\}/)?.[0];
    const latinRange = latin?.match(/unicode-range:\s*([^;]+);/)?.[1];

    expect(faces).toHaveLength(1);
    expect(face).toMatch(/font-family:\s*"Inter"\s*;/);
    expect(face).toContain(`url("${INTER_URL}")`);
    expect(face).toMatch(/font-display:\s*swap\s*;/);
    expect(range).not.toBeNull();
    expect(v4Weights).toEqual(expect.arrayContaining([400, 500, 600, 700]));
    for (const weight of v4Weights) {
      expect(weight).toBeGreaterThanOrEqual(Number(range?.[1]));
      expect(weight).toBeLessThanOrEqual(Number(range?.[2]));
    }
    expect(latinRange).toBeDefined();
    expect(ranges(face.match(/unicode-range:\s*([^;]+);/)?.[1])).toEqual(ranges(latinRange));
  });

  it("Given src/main.tsx, then it imports ./styles/fonts.css", () => {
    expect(read("src/main.tsx")).toMatch(/^import "\.\/styles\/fonts\.css";$/m);
  });

  it("Given fonts.css, then table cells and [data-money] use font-variant-numeric: tabular-nums", () => {
    const rule = fontsCss().match(/([^{}]+)\{\s*font-variant-numeric:\s*tabular-nums;\s*\}/);
    const selectors = (rule?.[1] ?? "").split(",").map((selector) => selector.trim());

    expect(selectors).toEqual(expect.arrayContaining(["td", "[data-money]"]));
  });
});

describe("Apple's font license", () => {
  it("Given the files git tracks, then no font file is named San Francisco or SF Pro", () => {
    const run = spawnSync("git", ["ls-files", ":/"], { cwd: webRoot, encoding: "utf8" });

    const fonts = run.stdout.split("\n").filter((path) => /\.(ttf|otf|ttc|woff2?)$/i.test(path));

    expect(run.status, run.stderr).toBe(0);
    expect(fonts.some((path) => path.endsWith(INTER_FILE))).toBe(true);
    expect(fonts.filter((path) => /san[\s_-]?francisco|sf[\s_-]?pro/i.test(path))).toEqual([]);
  });
});
