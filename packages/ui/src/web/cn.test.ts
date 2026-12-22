// B341: cn joins class names like shadcn's, and knows the v4 token names.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { cn } from "./index";

const require = createRequire(import.meta.url);
const themeCss = readFileSync(require.resolve("@jovi/tokens/theme.css"), "utf8");

/** Names of `--<kind>-<name>:` in theme.css, without the `--x--line-height` style parts. */
function themeNames(kind: "text" | "radius"): string[] {
  const names = [...themeCss.matchAll(new RegExp(`--${kind}-([a-z0-9-]+):`, "g"))].map(
    (match) => match[1] ?? "",
  );
  return names.filter((name) => !name.includes("--"));
}

describe("cn", () => {
  it('Given cn("px-2", false, "px-4"), then it answers "px-4" (later wins, falsy dropped)', () => {
    expect(cn("px-2", false, "px-4")).toBe("px-4");
  });

  it('Given cn("text-body", "text-text-primary"), then both stay; cn("text-body", "text-caption") keeps only text-caption', () => {
    expect(cn("text-body", "text-text-primary")).toBe("text-body text-text-primary");
    expect(cn("text-body", "text-caption")).toBe("text-caption");
  });

  it('Given cn("rounded-badge", "rounded-card"), then it answers "rounded-card"', () => {
    expect(cn("rounded-badge", "rounded-card")).toBe("rounded-card");
  });

  it("Given every --text-<name> and --radius-<name> in @jovi/tokens/theme.css, then cn knows the name", () => {
    const text = themeNames("text");
    const radius = themeNames("radius");
    expect(text.length).toBeGreaterThan(5);
    expect(radius.length).toBeGreaterThan(3);
    for (const name of text) {
      expect(cn(`text-${name}`, "text-text-primary"), name).toBe(`text-${name} text-text-primary`);
      expect(cn("text-body", `text-${name}`), name).toBe(`text-${name}`);
    }
    for (const name of radius) {
      expect(cn("rounded-badge", `rounded-${name}`), name).toBe(`rounded-${name}`);
    }
  });
});
