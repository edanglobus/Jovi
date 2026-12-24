// Specs: agent-os/specs/2026-12-22-0400-inter-font (B339) and 2026-12-24-0142-system-font (B365).
// The iPhone shows its own system font, so its build has no font file. Android gets Inter at build
// time from the expo-font config plugin: one XML family "Inter" with a weight per file.
import { tokens } from "@jovi/shared";
import { describe, expect, it } from "vitest";

// The app has no @types/node (React Native types only), so type just the fs calls we use.
interface Fs {
  readFileSync(path: URL, encoding: "utf8"): string;
  existsSync(path: URL): boolean;
}
const nodeProcess = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process;
const fs = nodeProcess.getBuiltinModule("node:fs") as Fs;

const mobileRoot = new URL("../../../", import.meta.url);
const readJson = (path: string) => JSON.parse(fs.readFileSync(new URL(path, mobileRoot), "utf8"));

type FontDefinition = { path: string; weight: number };
type FontsProps = {
  fonts?: string[];
  ios?: { fonts?: string[] };
  android?: { fonts?: { fontFamily: string; fontDefinitions: FontDefinition[] }[] };
};

const fontsPlugin = (): FontsProps | undefined => {
  const plugins = readJson("app.json").expo.plugins as unknown[];
  const entry = plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === "expo-font");
  return (entry as [string, FontsProps] | undefined)?.[1];
};

// Every weight the v4 type scale uses (400, 500, 600, 700).
const v4Weights = [...new Set(Object.values(tokens.text).map((style) => Number(style.fontWeight)))];
const interFile =
  /^\.\/node_modules\/@expo-google-fonts\/inter\/(\d{3})[A-Za-z]+\/Inter_\1[A-Za-z]+\.ttf$/;

describe("Inter on the phone", () => {
  it('Given apps/mobile/app.json, then the expo-font plugin lists no font for iOS, and for Android family "Inter" with one file per weight of the v4 type scale, and every listed file exists', () => {
    const props = fontsPlugin();
    // `fonts` at the top is for both platforms.
    const ios = [...(props?.fonts ?? []), ...(props?.ios?.fonts ?? [])];
    const families = props?.android?.fonts ?? [];
    const android = families[0]?.fontDefinitions ?? [];

    expect(v4Weights).toEqual(expect.arrayContaining([400, 500, 600, 700]));
    expect(ios).toEqual([]);
    expect(families.map((family) => family.fontFamily)).toEqual(["Inter"]);
    expect(android.map((font) => font.weight).sort()).toEqual([...v4Weights].sort());
    for (const font of android) {
      expect(font.path).toMatch(interFile);
      expect(Number(font.path.match(interFile)?.[1])).toBe(font.weight);
      expect(fs.existsSync(new URL(font.path, mobileRoot)), font.path).toBe(true);
    }
  });

  it("Given apps/mobile/package.json, then expo-font and @expo-google-fonts/inter are dependencies", () => {
    const dependencies = readJson("package.json").dependencies as Record<string, string>;

    expect(dependencies["expo-font"]).toBeDefined();
    expect(dependencies["@expo-google-fonts/inter"]).toBeDefined();
  });
});
