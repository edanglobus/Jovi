// B349: the one stylesheet the phone app imports. Compiled here with Tailwind's own compiler; the
// native styles Uniwind makes from it are checked in scripts/phone-ui-metro.test.mjs.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const stylesPath = new URL("./styles.css", import.meta.url).pathname;
const here = dirname(stylesPath);
const pkg = JSON.parse(readFileSync(join(here, "../package.json"), "utf8")) as {
  exports: Record<string, string>;
};

/** A CSS import's file. A bare package name means its `style` export, as in Tailwind's own tools. */
function stylesheetPath(id: string, base: string): string {
  const require = createRequire(join(base, "from.css"));
  if (id.endsWith(".css")) return require.resolve(id);
  const manifest = require.resolve(`${id}/package.json`);
  return join(dirname(manifest), JSON.parse(readFileSync(manifest, "utf8")).style);
}

function compiler() {
  expect(existsSync(stylesPath), "packages/ui/src/styles.css exists").toBe(true);
  return compile(readFileSync(stylesPath, "utf8"), {
    base: here,
    loadStylesheet: async (id, base) => {
      const path = stylesheetPath(id, base);
      return { path, base: dirname(path), content: readFileSync(path, "utf8") };
    },
  });
}

describe("@jovi/ui/styles.css", () => {
  it("Given packages/ui/package.json, then it exports ./styles.css as ./src/styles.css", () => {
    const target = pkg.exports["./styles.css"];

    expect(target).toBe("./src/styles.css");
  });

  it("Given the phone styles.css compiled by Tailwind, then it scans only packages/ui/src without web/, tests and stories, and bg-blue-500 makes no class (Tailwind's palette is off)", async () => {
    const { root, sources, build } = await compiler();

    const css = build(["bg-blue-500", "bg-bg-surface"]);

    const scanned = sources.filter((source) => !source.negated);
    const left = sources.filter((source) => source.negated).map((source) => source.pattern);
    expect(root).toBe("none");
    expect(scanned.map((source) => join(source.base, source.pattern, "/"))).toEqual([`${here}/`]);
    expect(left.some((pattern) => /^(\.\/)?web\b/.test(pattern))).toBe(true);
    expect(left.some((pattern) => pattern.includes("test"))).toBe(true);
    expect(left.some((pattern) => pattern.includes("stories"))).toBe(true);
    expect(css).toContain(".bg-bg-surface");
    expect(css).not.toContain(".bg-blue-500");
  });
});
