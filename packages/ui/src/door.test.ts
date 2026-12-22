// B349: what the phone door @jovi/ui gives out, and what it must not load.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

const here = new URL(".", import.meta.url).pathname;
const door = join(here, "index.ts");

/** Every `from "x"`, `import "x"`, `import("x")` and `require("x")` target of a file. */
function importsOf(file: string): string[] {
  const code = readFileSync(file, "utf8");
  return [...code.matchAll(/(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g)].map(
    (match) => match[1] ?? "",
  );
}

/** Every package the door reaches through its own files. */
function packagesFrom(file: string, seen = new Set<string>()): Set<string> {
  const packages = new Set<string>();
  if (seen.has(file)) return packages;
  seen.add(file);
  for (const target of importsOf(file)) {
    if (!target.startsWith(".")) {
      packages.add(target);
      continue;
    }
    const path = join(dirname(file), target);
    const next = [`${path}.ts`, `${path}.tsx`, join(path, "index.ts")].find(existsSync);
    if (next) for (const name of packagesFrom(next, seen)) packages.add(name);
  }
  return packages;
}

describe("@jovi/ui door", () => {
  it("Given @jovi/ui, then it exports haptic and the type HapticKind", () => {
    const code = readFileSync(door, "utf8");

    expect(code).toMatch(/export \{[^}]*\bhaptic\b[^}]*\}/);
    expect(code).toMatch(/export (?:type )?\{[^}]*\bHapticKind\b[^}]*\}/);
  });

  it("Given packages/ui/src/index.ts, then it does not export usePressScale or anything from Reanimated (so today's app does not load it)", () => {
    const motion = join(here, "motion");
    const motionCode = existsSync(motion)
      ? readdirSync(motion).map((name) => readFileSync(join(motion, name), "utf8"))
      : [];

    const packages = [...packagesFrom(door)];

    expect(motionCode.join("\n"), "src/motion has usePressScale").toMatch(
      /export (?:function|const) usePressScale\b/,
    );
    expect(readFileSync(door, "utf8")).not.toContain("usePressScale");
    expect(packages).toContain("react-native");
    expect(packages.filter((name) => /reanimated|worklets/.test(name))).toEqual([]);
  });
});
