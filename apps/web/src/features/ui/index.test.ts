// Spec: agent-os/specs/2026-12-22-0500-ui-icon (Screens keep their meaning).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const here = new URL(".", import.meta.url).pathname;
const webSrc = join(here, "../..");

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

describe("web icons come from @jovi/ui/web", () => {
  it("Given the web app, then features/ui has no own Icon.tsx, its index re-exports Icon from @jovi/ui/web, and no web file uses the old names alert, chevron-left, chevron-right or the flip prop", () => {
    expect(existsSync(join(here, "Icon.tsx"))).toBe(false);
    expect(readFileSync(join(here, "index.ts"), "utf8")).toMatch(
      /export \{ Icon, type IconName \} from "@jovi\/ui\/web"/,
    );
    const code = filesUnder(webSrc).filter(
      (file) => /\.(ts|tsx|css)$/.test(file) && !/\.test\.tsx?$/.test(file),
    );
    for (const file of code) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(
        /(name|icon)[=:]\s*\{?\s*"(alert|chevron-left|chevron-right)"/,
      );
      expect(text, file).not.toMatch(/"chevron-(left|right)"/);
      expect(text, file).not.toMatch(/<Icon\b[^>]*\bflip\b/);
      expect(text, file).not.toMatch(/data-flip/);
    }
  });
});
