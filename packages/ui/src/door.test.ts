// B349: what the phone door @jovi/ui gives out, and what it must not load.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import * as phone from "./index";
import * as web from "./web";

vi.mock("./haptic", () => ({ haptic: vi.fn() }));

const here = new URL(".", import.meta.url).pathname;
const door = join(here, "index.ts");

/** Every `from "x"`, `import "x"`, `import("x")` and `require("x")` target of a file. */
function importsOf(file: string): string[] {
  const code = readFileSync(file, "utf8");
  return [...code.matchAll(/(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g)].map(
    (match) => match[1] ?? "",
  );
}

/** Every package the door reaches through its own files (`seen` gets the files). */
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

/** Every source file under a folder, without tests and stories. */
const sources = (folder: string) =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => /\.tsx?$/.test(name) && !/\.(?:test|stories)\./.test(name))
    .map((name) => join(folder, name));

describe("@jovi/ui door", () => {
  // Spec: agent-os/specs/2027-01-02-0100-steady-forms (B1001)
  it("Given the phone's code, then only PlainInput draws React Native's own TextInput", () => {
    const files = [...sources(here), ...sources(join(here, "../../../apps/mobile/src"))];

    const drawn = files.filter((file) => /^\s*<TextInput\b/m.test(readFileSync(file, "utf8")));

    expect(drawn.map((file) => file.split("/").pop())).toEqual(["PlainInput.tsx"]);
  });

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

  // Spec: agent-os/specs/2026-12-22-2011-phone-primitives (B350).
  it("Given Button, Badge, Input, Checkbox, Avatar, Segmented, Card, GroupCard and ListRow, then @jovi/ui and @jovi/ui/web both export them", () => {
    const names = [
      "Button",
      "Badge",
      "Input",
      "Checkbox",
      "Avatar",
      "Segmented",
      "Card",
      "GroupCard",
      "ListRow",
    ];

    const missing = (door: object) => names.filter((name) => !(name in door));

    expect(missing(web), "@jovi/ui/web").toEqual([]);
    expect(missing(phone), "@jovi/ui").toEqual([]);
  });

  it("Given packages/ui/src/index.ts, then nothing it reaches imports Reanimated, Worklets or tailwind-merge", () => {
    const files = new Set<string>();

    const packages = [...packagesFrom(door, files)];

    // The press is behind the door now, so this looks at it too.
    expect([...files]).toContain(join(here, "motion/use-press-scale.ts"));
    expect(packages.filter((name) => /reanimated|worklets|tailwind-merge/.test(name))).toEqual([]);
  });
});
