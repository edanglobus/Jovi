/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readTokenFiles } from "../scripts/read-token-files";
import { toThemeCss, toTokens, toTokensTs } from "./build";
import { resolveColors } from "./dtcg";
import { tokens } from "./index";

const files = Object.values(readTokenFiles());
const css = toThemeCss(files);
// B365: San Francisco on Apple devices, Inter on all others.
const fontStack =
  '-apple-system, BlinkMacSystemFont, "Inter", ui-sans-serif, system-ui, sans-serif';

/** The lines inside `@theme { ... }`, trimmed. */
function themeLines(text: string): string[] {
  const block = text.match(/@theme\s*\{([^}]*)\}/);
  return (block?.[1] ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("/*"));
}

/** camelCase (tokens.ts) to kebab-case (theme.css): heading1 -> heading-1. */
function kebab(name: string): string {
  return name.replace(/([a-z])([A-Z0-9])/g, "$1-$2").toLowerCase();
}

/** `--name: value;` lines as a map. */
function themeVars(text: string): Map<string, string> {
  return new Map(
    themeLines(text).map((line) => {
      const [name = "", ...rest] = line.replace(/;$/, "").split(":");
      return [name.trim(), rest.join(":").trim()];
    }),
  );
}

/** What a theme.css value must look like: hex colors, px sizes, em letter spacing, a font list. */
function shapeOf(name: string): RegExp {
  const shapes: [boolean, RegExp][] = [
    [name.startsWith("--color-"), /^#[0-9A-F]{6}([0-9A-F]{2})?$/],
    [name.endsWith("--letter-spacing"), /^-?[\d.]+em$/],
    [name.endsWith("--font-weight"), /^\d{3}$/],
    [name.startsWith("--font-"), /^(?:[\w-]+|"[^"]+")(?:, (?:[\w-]+|"[^"]+"))*$/],
  ];
  return shapes.find(([matches]) => matches)?.[1] ?? /^\d+px$/;
}

/** tokens.ts written back as the theme.css variables it should match. */
function tokensAsCssVars(): Map<string, string> {
  const vars = new Map<string, string>();
  for (const [group, steps] of Object.entries(tokens.color.primitive)) {
    if (typeof steps === "string") vars.set(`--color-${group}`, steps);
    else for (const [step, hex] of Object.entries(steps)) vars.set(`--color-${group}-${step}`, hex);
  }
  for (const [group, names] of Object.entries(tokens.color.semantic)) {
    for (const [name, hex] of Object.entries(names)) {
      vars.set(`--color-${group}-${kebab(name)}`, hex);
    }
  }
  for (const [name, px] of Object.entries(tokens.radius))
    vars.set(`--radius-${kebab(name)}`, `${px}px`);
  for (const [name, style] of Object.entries(tokens.text)) {
    vars.set(`--text-${kebab(name)}`, `${style.fontSize}px`);
    vars.set(`--text-${kebab(name)}--line-height`, `${style.lineHeight}px`);
    vars.set(`--text-${kebab(name)}--font-weight`, style.fontWeight);
  }
  vars.set("--font-sans", tokens.font.sans);
  vars.set("--spacing", `${tokens.space[1]}px`);
  return vars;
}

describe("theme.css", () => {
  it("Given the JSON, when the writer runs, then theme.css is one Tailwind v4 @theme block that starts with --*: initial; and sets --spacing: 4px", () => {
    expect(css.match(/@theme/g)).toHaveLength(1);
    const lines = themeLines(css);

    expect(lines[0]).toBe("--*: initial;");
    expect(lines).toContain("--spacing: 4px;");
  });

  it("Given theme.css, then every color is hex, every size is px (letter spacing in em), and it holds no oklch, no rem and no var( alias left unresolved", () => {
    expect(css).not.toContain("oklch");
    expect(css).not.toMatch(/\drem/);
    expect(css).not.toContain("var(");
    expect(css).not.toMatch(/\{(primitive|semantic|font)\./);
    for (const [name, value] of themeVars(css)) {
      if (name !== "--*") expect(value, name).toMatch(shapeOf(name));
    }
  });

  it("Given a semantic color, when written, then its variable is --color-<group>-<name> (e.g. --color-text-primary: #0E1B2B) and holds the resolved primitive value", () => {
    const vars = themeVars(css);
    const { semantic, primitive } = resolveColors(files);

    expect(vars.get("--color-text-primary")).toBe("#0E1B2B");
    expect(vars.get("--color-action-primary-hover")).toBe(primitive["brand/800"]);
    for (const [name, hex] of Object.entries(semantic)) {
      expect(vars.get(`--color-${name.replace("/", "-")}`), name).toBe(hex);
    }
    for (const [name, hex] of Object.entries(primitive)) {
      expect(vars.get(`--color-${name.replace("/", "-")}`), name).toBe(hex);
    }
  });

  it("Given a text style, when written, then it gives --text-<name> (font size), and --text-<name>--line-height, --text-<name>--font-weight, --text-<name>--letter-spacing when the style has them", () => {
    const vars = themeVars(css);

    expect(vars.get("--text-display")).toBe("36px");
    expect(vars.get("--text-display--line-height")).toBe("44px");
    expect(vars.get("--text-display--font-weight")).toBe("600");
    expect(vars.get("--text-display--letter-spacing")).toBe("-0.02em");
    expect(vars.get("--text-heading-2--letter-spacing")).toBe("-0.015em");
    expect(vars.get("--text-body-small")).toBe("14px");
    expect(vars.get("--text-body")).toBe("16px");
    expect(vars.get("--text-body--line-height")).toBe("24px");
    expect(vars.get("--text-body--font-weight")).toBe("400");
    expect(vars.has("--text-body--letter-spacing")).toBe(false);
    expect(vars.get("--text-large-title--line-height")).toBe("41px");
  });

  it('Given the JSON, when the writer runs, then --font-sans in theme.css and tokens.font.sans are both -apple-system, BlinkMacSystemFont, "Inter", ui-sans-serif, system-ui, sans-serif', () => {
    const vars = themeVars(css);

    expect(vars.get("--font-sans")).toBe(fontStack);
    expect(toTokens(files).font.sans).toBe(fontStack);
    expect(tokens.font.sans).toBe(fontStack);
  });

  it("Given the font stack, then the Apple names come before Inter, and system-ui and ui-sans-serif come after it, so Windows and Android show Inter", () => {
    const families = (themeVars(css).get("--font-sans") ?? "")
      .split(",")
      .map((name) => name.trim());

    const inter = families.indexOf('"Inter"');

    expect(inter).toBeGreaterThan(0);
    expect(families.slice(0, inter)).toEqual(["-apple-system", "BlinkMacSystemFont"]);
    expect(families.slice(inter + 1)).toEqual(
      expect.arrayContaining(["ui-sans-serif", "system-ui"]),
    );
  });

  it("Given the radius tokens, when written, then they are --radius-badge: 6px ... --radius-full: 9999px", () => {
    const radius = themeLines(css).filter((line) => line.startsWith("--radius-"));

    expect(radius).toEqual([
      "--radius-badge: 6px;",
      "--radius-control: 8px;",
      "--radius-card: 12px;",
      "--radius-sheet: 16px;",
      "--radius-phone-card: 24px;",
      "--radius-full: 9999px;",
    ]);
  });

  it("Given the committed packages/tokens/src/theme.css, then it equals the writer's output exactly; a changed JSON value fails this until pnpm --filter @jovi/tokens tokens is run", () => {
    const committed = readFileSync(new URL("./theme.css", import.meta.url), "utf8");

    expect(committed).toBe(css);
  });
});

describe("tokens.ts", () => {
  it("Given @jovi/tokens, then tokens has color.primitive, color.semantic, radius, space, text and font, with the same resolved values as theme.css", () => {
    const vars = themeVars(css);

    expect(Object.keys(tokens).sort()).toEqual(["color", "font", "radius", "space", "text"]);
    expect(Object.keys(tokens.color).sort()).toEqual(["primitive", "semantic"]);
    expect(Object.values(tokens.space)).toEqual([4, 8, 12, 16, 20, 24, 32, 40, 48]);
    const written = tokensAsCssVars();
    expect(written.size).toBeGreaterThan(80);
    for (const [name, value] of written) expect(vars.get(name), name).toBe(value);
  });

  it("Given a text style with letter spacing in em, when written to tokens.ts, then letterSpacing is px rounded to 2 places (display 36 x -2% = -0.72)", () => {
    expect(tokens.text.display.letterSpacing).toBe(-0.72);
    expect(tokens.text.heading1.letterSpacing).toBe(-0.6);
    expect(tokens.text.heading2.letterSpacing).toBe(-0.36);
    expect(tokens.text.largeTitle.letterSpacing).toBe(-0.68);
    expect("letterSpacing" in tokens.text.body).toBe(false);
  });

  it("Given the committed packages/tokens/src/tokens.ts, then it equals the writer's output exactly; a changed JSON value fails this until pnpm --filter @jovi/tokens tokens is run", () => {
    const committed = readFileSync(new URL("./tokens.ts", import.meta.url), "utf8");

    expect(committed).toBe(toTokensTs(files));
    expect(tokens).toEqual(toTokens(files));
  });
});
