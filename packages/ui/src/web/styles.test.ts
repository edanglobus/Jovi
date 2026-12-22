// B341: the one stylesheet the web imports. Compiled here with Tailwind's own compiler.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const stylesPath = new URL("./styles.css", import.meta.url).pathname;

async function compiler() {
  return compile(readFileSync(stylesPath, "utf8"), {
    base: dirname(stylesPath),
    loadStylesheet: async (id, base) => {
      const path = require.resolve(id, { paths: [base] });
      return { path, base: dirname(path), content: readFileSync(path, "utf8") };
    },
  });
}

async function build(candidates: string[]): Promise<string> {
  return (await compiler()).build(candidates);
}

/** The body of the first `@layer <name> { ... }` block that holds `needle`. */
function layerHolding(css: string, name: string, needle: string): boolean {
  const start = css.indexOf(`@layer ${name} {`);
  if (start < 0) return false;
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}") depth--;
    if (depth === 0) return css.slice(start, i).includes(needle);
  }
  return false;
}

describe("@jovi/ui/web styles.css", () => {
  it("Given styles.css compiled by Tailwind with no classes, then the output has no preflight and sets no --color-* variable", async () => {
    const css = await build([]);
    expect(css).not.toContain("box-sizing");
    expect(css).not.toMatch(/body\s*\{[^}]*margin:\s*0/);
    expect(css).not.toContain("--color-");
  });

  it("Given styles.css compiled with bg-bg-surface text-text-primary rounded-card, then the theme layer has their values and the classes sit in the utilities layer", async () => {
    const css = await build(["bg-bg-surface", "text-text-primary", "rounded-card"]);
    expect(layerHolding(css, "theme", "--color-bg-surface: #FFFFFF")).toBe(true);
    expect(layerHolding(css, "theme", "--color-text-primary: #0E1B2B")).toBe(true);
    expect(layerHolding(css, "theme", "--radius-card: 12px")).toBe(true);
    for (const name of ["bg-bg-surface", "text-text-primary", "rounded-card"]) {
      expect(layerHolding(css, "utilities", `.${name}`), name).toBe(true);
    }
  });

  it("Given styles.css, then Tailwind scans only the door's own files (not the app, not tests)", async () => {
    const { root, sources } = await compiler();
    expect(root).toBe("none");
    expect(sources).toEqual([
      { base: dirname(stylesPath), pattern: "./", negated: false },
      { base: dirname(stylesPath), pattern: "./**/*.test.{ts,tsx}", negated: true },
    ]);
  });

  it("Given styles.css compiled with bg-blue-500, then no class is made (Tailwind's default palette is off)", async () => {
    const css = await build(["bg-blue-500"]);
    expect(css).not.toContain(".bg-blue-500");
  });
});
