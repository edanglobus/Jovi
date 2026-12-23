// Spec: agent-os/specs/2026-12-23-2345-web-v4-last-parts (Whole).
/// <reference types="node" />
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cssRules } from "../../../test/css-rules";

const web = fileURLToPath(new URL("../../../", import.meta.url));
const at = (path: string) => join(web, "src", path);
const read = (path: string) => readFileSync(path, "utf8");

const PARTS = [
  "features/settings/components/SettingsHeader.tsx",
  "features/ui/ErrorState.tsx",
  "features/ui/LoadingState.tsx",
  "features/ui/Banner.tsx",
  "features/ui/ShareChoices.tsx",
  "features/ui/PercentStepper.tsx",
  "features/auth/components/LogOutCard.tsx",
];
const SHEETS = ["features/ui/ui.css", "features/settings/settings-tabs.css"];

const colorNames = (css: string) =>
  new Set([...css.matchAll(/(--color-[a-z0-9-]+)\s*:/g)].map((one) => one[1] ?? ""));
const v4 = colorNames(read(join(web, "../../packages/tokens/src/theme.css")));
const v3 = [...colorNames(read(at("styles/tokens.css")))].filter((name) => !v4.has(name));

const usedColors = (source: string) =>
  [...source.matchAll(/var\((--color-[a-z0-9-]+)/g)].map((one) => one[1] ?? "");

/** What one file still has of the old look. */
function oldLook(path: string): string[] {
  const source = read(at(path));
  const imports = [...source.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+"([^"]+)"/g)];
  const taken = imports.flatMap(([, names = "", from = ""]) =>
    names.split(",").map((name) => ({ name: name.trim(), from })),
  );
  return [
    ...(/\bstyle=/.test(source) ? ["inline style"] : []),
    ...taken
      .filter(
        ({ name, from }) => !from.startsWith("@jovi/") && /^(text|muted|iconTile)$/.test(name),
      )
      .map(({ name }) => name),
    ...taken
      .filter(({ name, from }) => name === "Button" && from !== "@jovi/ui/web")
      .map(() => "old Button"),
    ...usedColors(source).filter((color) => v3.includes(color)),
  ].map((what) => `${path}: ${what}`);
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

describe("Whole", () => {
  it("Given the files of these parts, then none has an inline style or reads `text`, `muted`, `iconTile`, the old `Button` or a v3 color, and `AuthCard` and `authStyles` are gone", () => {
    const found = PARTS.flatMap(oldLook);
    const left = ["AuthCard.tsx", "styles.ts", "styles.test.ts"].filter((file) =>
      existsSync(at(`features/auth/components/${file}`)),
    );

    expect(found).toEqual([]);
    expect(left).toEqual([]);
  });

  it("Given `ui.css` and `settings-tabs.css`, then every color, and every focus ring, is a v4 variable that `@jovi/tokens` has", () => {
    expect(SHEETS.filter((sheet) => !existsSync(at(sheet)))).toEqual([]);
    const used = new Set<string>();

    for (const sheet of SHEETS) {
      const rules = cssRules(at(sheet));
      const values = rules.flatMap((rule) => [...rule.body.values()]);
      const colors = values.flatMap(usedColors);
      const rings = rules.filter((rule) => rule.selector.includes(":focus-visible"));
      for (const color of colors) used.add(color);

      expect(colors, sheet).not.toHaveLength(0);
      expect(
        colors.filter((color) => !v4.has(color)),
        sheet,
      ).toEqual([]);
      expect(
        values.filter((value) =>
          /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch)\(|(?<![-\w])(white|black|red|blue|gr[ae]y|green|orange)(?![-\w])/i.test(
            value,
          ),
        ),
        sheet,
      ).toEqual([]);
      expect(rings, sheet).not.toHaveLength(0);
      for (const ring of rings) {
        expect([...ring.body.values()].join(" "), ring.selector).toContain(
          "var(--color-focus-ring)",
        );
      }
    }

    // Tailwind leaves a variable nothing of its own reads out of the build.
    const outDir = mkdtempSync(join(tmpdir(), "jovi-v4-look-"));
    try {
      const run = spawnSync(
        "pnpm",
        ["exec", "vite", "build", "--bypass-lock", "--outDir", outDir, "--emptyOutDir"],
        { cwd: web, encoding: "utf8" },
      );
      const built = colorNames(
        filesUnder(outDir)
          .filter((file) => file.endsWith(".css"))
          .map(read)
          .join("\n"),
      );

      expect(run.status, `${run.stdout}${run.stderr}`).toBe(0);
      expect([...used].filter((color) => !built.has(color))).toEqual([]);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  }, 120_000);
});
