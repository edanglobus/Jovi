/// <reference types="node" />
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { colors, radius, space, textStyles, typography } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { toCssVariables } from "./css-variables";

const tokens = { colors, space, radius, textStyles, typography };
const webRoot = fileURLToPath(new URL("../..", import.meta.url));
const srcRoot = join(webRoot, "src");

/** The lines between `:root {` and `}`, trimmed. */
function rootLines(css: string): string[] {
  const block = css.match(/:root\s*\{([^}]*)\}/);
  return (block?.[1] ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

describe("toCssVariables", () => {
  it("Given the tokens, when toCssVariables runs, then each color, space and radius is one --<group>-<kebab-name>: <value> line under :root, numbers in px", () => {
    const lines = rootLines(toCssVariables(tokens));

    for (const [name, value] of Object.entries(colors)) {
      const kebab = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
      expect(lines.filter((line) => line === `--color-${kebab}: ${value};`)).toHaveLength(1);
    }
    for (const [name, value] of Object.entries(space)) {
      expect(lines.filter((line) => line === `--space-${name}: ${value}px;`)).toHaveLength(1);
    }
    for (const [name, value] of Object.entries(radius)) {
      expect(lines.filter((line) => line === `--radius-${name}: ${value}px;`)).toHaveLength(1);
    }
    expect(lines).toContain(`--color-ink-muted: ${colors.inkMuted};`);
    expect(lines).toContain("--radius-full: 999px;");
  });

  it("Given a text style, when toCssVariables runs, then it gives --text-<name>-font-size, -font-weight, and -line-height and -letter-spacing only when the style has them; there is no --font-mono", () => {
    const lines = rootLines(toCssVariables(tokens));

    expect(lines).toContain("--text-large-title-font-size: 34px;");
    expect(lines).toContain("--text-large-title-font-weight: 600;");
    expect(lines).toContain("--text-large-title-line-height: 40px;");
    expect(lines).toContain("--text-large-title-letter-spacing: -0.8px;");
    expect(lines).toContain("--text-body-font-size: 17px;");
    expect(lines).toContain("--text-body-font-weight: 400;");
    expect(lines.some((line) => line.startsWith("--text-body-line-height"))).toBe(false);
    expect(lines.some((line) => line.startsWith("--text-body-letter-spacing"))).toBe(false);
    expect(lines).toContain("--text-subhead-line-height: 18px;");
    expect(lines.some((line) => line.startsWith("--text-subhead-letter-spacing"))).toBe(false);
    expect(lines).toContain("--text-number-xl-font-size: 40px;");
    expect(lines.some((line) => line.startsWith("--font-mono"))).toBe(false);
  });

  it("Given the tokens, when toCssVariables runs, then --font-family is the font stack, the same value as --font-sans", () => {
    const lines = rootLines(toCssVariables(tokens));
    const theme = variables(read("../../../../packages/tokens/src/theme.css"));

    const family = lines.find((line) => line.startsWith("--font-family:"));

    expect(family).toBe(
      '--font-family: -apple-system, BlinkMacSystemFont, "Inter", ui-sans-serif, system-ui, sans-serif;',
    );
    expect(family).toBe(`--font-family: ${theme.get("--font-sans")};`);
  });

  it("Given the committed apps/web/src/styles/tokens.css, then it equals toCssVariables of the shared tokens exactly (run pnpm --filter @jovi/web tokens after a token change)", () => {
    const committed = readFileSync(join(srcRoot, "styles/tokens.css"), "utf8");

    const expected = toCssVariables(tokens);

    expect(committed, "tokens.css is stale: run pnpm --filter @jovi/web tokens").toBe(expected);
  });

  it("Given pnpm --filter @jovi/web build, then the built CSS holds --color-accent with the token's value", () => {
    const outDir = mkdtempSync(join(tmpdir(), "jovi-web-build-"));

    try {
      const run = spawnSync(
        "pnpm",
        ["exec", "vite", "build", "--bypass-lock", "--outDir", outDir, "--emptyOutDir"],
        {
          cwd: webRoot,
          encoding: "utf8",
        },
      );
      const css = filesUnder(outDir)
        .filter((file) => file.endsWith(".css"))
        .map((file) => readFileSync(file, "utf8"))
        .join("\n");

      expect(run.status, `${run.stdout}${run.stderr}`).toBe(0);
      expect(css).toMatch(new RegExp(`--color-accent:\\s*${colors.accent}`, "i"));
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  }, 120_000);

  it("Given apps/web/src, then no file outside styles/tokens.css has a raw hex color", () => {
    const hex = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/;

    const offenders = filesUnder(srcRoot)
      .filter((file) => relative(srcRoot, file) !== join("styles", "tokens.css"))
      // A picture's bytes can look like one.
      .filter((file) => !/\.(webp|png|woff2)$/.test(file))
      .filter((file) => hex.test(readFileSync(file, "utf8")))
      .map((file) => relative(srcRoot, file));

    expect(offenders).toEqual([]);
  });
});

// B341: the v4 Tailwind theme (from @jovi/ui/web) loads next to the v3 tokens.css without
// changing a screen. tokens.css is unlayered, so it wins any name both set (B337 spike).
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

/** `--name: value` pairs a CSS file sets. */
function variables(css: string): Map<string, string> {
  return new Map(
    [...css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1] ?? "", m[2] ?? ""]),
  );
}

describe("v4 theme next to tokens.css", () => {
  it("Given tokens.css and @jovi/tokens/theme.css, then the only variable both set is --radius-full, and both values are at least 999px (a pill)", () => {
    const old = variables(read("./tokens.css"));
    const v4 = variables(read("../../../../packages/tokens/src/theme.css"));
    const shared = [...old.keys()].filter((name) => v4.has(name));
    expect(shared).toEqual(["--radius-full"]);
    for (const value of [old.get("--radius-full"), v4.get("--radius-full")]) {
      expect(Number.parseInt(value ?? "0", 10)).toBeGreaterThanOrEqual(999);
    }
  });

  it("Given apps/web, then vite.config.ts uses the @tailwindcss/vite plugin and main.tsx imports @jovi/ui/web/styles.css before ./styles/tokens.css", () => {
    const vite = read("../../vite.config.ts");
    expect(vite).toMatch(/import tailwindcss from "@tailwindcss\/vite";/);
    expect(vite).toMatch(/plugins:\s*\[[^\]]*tailwindcss\(\)/);
    const main = read("../main.tsx");
    const door = main.indexOf('import "@jovi/ui/web/styles.css";');
    const old = main.indexOf('import "./styles/tokens.css";');
    expect(door).toBeGreaterThanOrEqual(0);
    expect(old).toBeGreaterThan(door);
  });
});
