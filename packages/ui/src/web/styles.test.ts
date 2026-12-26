// B341: the one stylesheet the web imports. Compiled here with Tailwind's own compiler.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { Window } from "happy-dom";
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

/** Rules with no rule inside them, each with its own selector. */
function rulesOf(css: string) {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{};]+)\{([^{}]*)\}/g)].map(
    ([, selector = "", body = ""]) => ({ selector: selector.trim(), body }),
  );
}

describe("@jovi/ui/web styles.css", () => {
  it("Given styles.css compiled by Tailwind with no classes, then the output has no preflight and sets no --color-* variable but those of the looks (B672)", async () => {
    const css = await build([]);
    expect(css).not.toContain("box-sizing");
    expect(css).not.toMatch(/body\s*\{[^}]*margin:\s*0/);
    const others = rulesOf(css).filter(
      ({ selector }) => !/\[data-(look|background)=/.test(selector),
    );
    expect(others.filter(({ body }) => /--color-[\w-]+:/.test(body))).toEqual([]);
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

// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, B672).
describe("styles.css in Dark (B672)", () => {
  const forLook = (css: string, look: string) =>
    rulesOf(css).filter(({ selector }) => selector.includes(`[data-look="${look}"]`));

  it('Given Dark, when the page has `data-look="dark"`, then styles.css holds the dark colors, and the light ones for a light box', async () => {
    const css = await build([]);

    const bodies = (look: string) =>
      forLook(css, look)
        .map(({ body }) => body)
        .join("\n");

    expect(bodies("dark")).toMatch(/--color-bg-page:\s*#0B1420/i);
    expect(bodies("light")).toMatch(/--color-bg-page:\s*#F7F6F3/i);
  });

  it("Given Dark, when a list, a box to tick or a scroll bar of the browser shows, then the browser draws it dark, and light in Light", async () => {
    const css = await build([]);

    const schemes = ["light", "dark"].map((look) =>
      forLook(css, look).flatMap(({ body }) => body.match(/color-scheme:\s*[^;]+/g) ?? []),
    );

    expect(schemes.map((found) => found.at(-1)?.replace(/\s/g, ""))).toEqual([
      "color-scheme:light",
      "color-scheme:dark",
    ]);
  });

  it("Given nothing was chosen on a computer set to dark, then a `dark:` class waits for `data-look`, never for the computer", async () => {
    const css = await build(["dark:shadow-none"]);

    expect(css).toContain("shadow-none");
    expect(css).not.toContain("prefers-color-scheme");
    expect(css).toMatch(/\.dark\\:shadow-none[^}]*data-look="?dark/);
  });

  it("Given a light box in a dark page (the receipt preview), then a `dark:` class works on the page and not in the box", async () => {
    const css = await build(["dark:shadow-none"]);
    // happy-dom can't read a list inside :where() or :not(), so each part is asked on its own.
    const [, on = "", off = ""] =
      css.match(/\.dark\\:shadow-none:where\((.*?)\):where\(:not\((.*?)\)\s*\)\s*\{/) ?? [];
    const { document } = new Window();
    document.body.innerHTML =
      '<div data-look="dark"><b id="page"></b><div id="box" data-look="light"><b id="inside"></b></div></div>' +
      '<div data-look="light"><b id="light"></b></div>';

    const isIn = (id: string, list: string) =>
      list.split(",").some((one) => document.getElementById(id)?.matches(one.trim()));
    const dark = ["page", "box", "inside", "light"].filter((id) => isIn(id, on) && !isIn(id, off));

    expect(dark).toEqual(["page"]);
  });
});
