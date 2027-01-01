/// <reference types="node" />
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CHOICES, colors, radius, space, textStyles, typography } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { cssRules } from "../../test/css-rules";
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
      // The street (B673) is a drawing: its colors are its own, no token of the app.
      .filter((file) => !/features[\\/]brand[\\/]assets[\\/]street-[\w-]+\.svg$/.test(file))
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

// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, B672). About 40 files still use the
// v3 names, so in Dark each name points at a v4 color.
describe("the old names in Dark (B672)", () => {
  const DARK: Record<keyof typeof colors, string> = {
    ink: "text-primary",
    inkMuted: "text-tertiary",
    inkFaint: "text-quaternary",
    background: "bg-page",
    surface: "bg-surface",
    warm: "bg-selected",
    soft: "bg-selected",
    separator: "border-default",
    accent: "text-link",
    accentFillInk: "text-link",
    accentSoft: "bg-brand-selected",
    accentFill: "bg-brand-selected",
    success: "status-success",
    warning: "status-warning",
    danger: "status-danger",
    successSoft: "status-success-bg",
    warningSoft: "status-warning-bg",
    dangerSoft: "status-danger-bg",
  };
  const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  /** What a stylesheet of this folder says for `data-look="dark"`. */
  const inDark = (file: string) =>
    new Map(
      cssRules(join(srcRoot, "styles", file))
        .filter(({ selector }) => selector.includes('[data-look="dark"]'))
        .flatMap(({ body }) => [...body]),
    );

  it("Given Dark, when a page with the old names shows, then each has a dark value, so no light box and no dark word is left", () => {
    const values = inDark("dark.css");

    expect(Object.keys(DARK).sort()).toEqual(Object.keys(colors).sort());
    expect(Object.fromEntries(values)).toEqual(
      Object.fromEntries(
        Object.entries(DARK).map(([name, v4]) => [`--color-${kebab(name)}`, `var(--color-${v4})`]),
      ),
    );
  });

  it("Given dark.css, then every color it points at is one looks.css sets for Dark", () => {
    const looks = read("../../../../packages/tokens/src/looks.css");
    const dark = variables(looks.match(/\[data-look="dark"\]\s*\{[^}]*\}/)?.[0] ?? "");

    const targets = [...inDark("dark.css").values()].map((value) => value.slice(4, -1));

    expect(targets).not.toHaveLength(0);
    expect(targets.filter((name) => !dark.has(name))).toEqual([]);
  });

  it("Given main.tsx, then dark.css comes after tokens.css, so its values win in Dark", () => {
    const main = read("../main.tsx");

    const old = main.indexOf('import "./styles/tokens.css";');
    const dark = main.indexOf('import "./styles/dark.css";');

    expect(old).toBeGreaterThanOrEqual(0);
    expect(dark).toBeGreaterThan(old);
  });

  it("Given Dark, when a page is short or pulled past its end, then what shows behind it is dark too", () => {
    const base = inDark("base.css");

    expect(base.get("background") ?? base.get("background-color")).toBe("var(--color-bg-page)");
  });
});

// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background, B673). The old page names have
// a fixed Clean value, so on a color they point at the v4 colors that follow it.
describe("the old names on a background (B673)", () => {
  /** Whether a selector of dark.css reaches `<html data-look="light" data-background="…">`. */
  const reaches = (selector: string, background: string) =>
    selector.split(",").some((one) => {
      const rest = one
        .replaceAll(`:not([data-background="${background}"])`, " never ")
        .replace(/:not\(\[data-background="[a-z]+"\]\)/g, "")
        .replaceAll('[data-look="light"]', "")
        .replaceAll(`[data-background="${background}"]`, "")
        .replaceAll("[data-background]", "")
        .trim();
      return ["", "html", ":root"].includes(rest);
    });
  const onLight = (background: string) =>
    Object.fromEntries(
      cssRules(join(srcRoot, "styles/dark.css"))
        .filter(({ selector }) => reaches(selector, background))
        .flatMap(({ body }) => [...body]),
    );

  it.each(BACKGROUND_CHOICES.filter((name) => name !== "clean"))(
    "Given %s in Light, then the page, selected and line colors of the old names follow, and text, buttons and status colors do not change",
    (background) => {
      expect(onLight(background)).toEqual({
        "--color-background": "var(--color-bg-page)",
        "--color-warm": "var(--color-bg-selected)",
        "--color-soft": "var(--color-bg-selected)",
        "--color-separator": "var(--color-border-default)",
      });
    },
  );

  it("Given Clean in Light, then no old name changes", () => {
    expect(onLight("clean")).toEqual({});
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "More on a laptop's screen" (B961).
const compact = read("./compact.css");
const sizes = (css: string) =>
  new Map([...css.matchAll(/(--[\w-]+): ([\d.]+)px;/g)].map(([, name, px]) => [name, Number(px)]));

describe("More on a laptop's screen", () => {
  it("Given a computer in the new look, then each size is a size of the theme, and smaller", () => {
    const full = sizes(read("../../../../packages/tokens/src/theme.css") + read("./tokens.css"));
    const small = [...sizes(compact)];
    expect(small.length).toBeGreaterThan(20);
    expect(small.filter(([name, px]) => !(px < (full.get(name) ?? 0)))).toEqual([]);
  });

  it("Given small words, then none is under 11 px", () => {
    const words = [...sizes(compact)].filter(([name]) =>
      /^--text-(?!.*line-height)/.test(name ?? ""),
    );
    expect(words.filter(([, px]) => px < 11)).toEqual([]);
  });

  it("Given a finger, a phone's width or the look of today, then the sizes stay", () => {
    expect(compact).toContain("@media (min-width: 600px) and (pointer: fine)");
    expect([...compact.matchAll(/^ {2}(\S.*) \{$/gm)].map(([, rule]) => rule)).toEqual([
      ':root[data-new-look="on"]',
      // Made of --spacing, they would cut the letters that go under the line.
      ':root[data-new-look="on"] .leading-5',
      ':root[data-new-look="on"] .leading-4',
    ]);
  });
});
