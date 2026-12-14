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

  it("Given a text style, when toCssVariables runs, then it gives --text-<name>-font-size, -font-weight, and -line-height and -letter-spacing only when the style has them; --font-family and --font-mono come from typography", () => {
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
    expect(lines.find((line) => line.startsWith("--font-family:"))).toMatch(
      /^--font-family: "?Geist"?;$/,
    );
    expect(lines.find((line) => line.startsWith("--font-mono:"))).toMatch(
      /^--font-mono: "?Geist Mono"?;$/,
    );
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
        ["exec", "vite", "build", "--outDir", outDir, "--emptyOutDir"],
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
      .filter((file) => hex.test(readFileSync(file, "utf8")))
      .map((file) => relative(srcRoot, file));

    expect(offenders).toEqual([]);
  });
});
