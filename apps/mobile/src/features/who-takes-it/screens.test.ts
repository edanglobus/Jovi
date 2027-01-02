// Spec: agent-os/specs/2026-12-23-1046-who-should-take-it (B377): how the sheet, its route and the Assign buttons are wired.
// Screens and route files don't load in node, so they are read from disk.
import { describe, expect, it } from "vitest";

interface Entry {
  name: string;
  isDirectory(): boolean;
}
// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL, options: { withFileTypes: true }): Entry[];
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const src = new URL("../../", import.meta.url);
/** The file's code without comments; a file that is not there yet is empty. */
const read = (path: string) => {
  const url = new URL(path, src);
  if (!fs.existsSync(url)) return "";
  return fs.readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
};
/** Every code file of a feature, without its tests. */
const files = (dir: string): string[] =>
  fs.readdirSync(new URL(`${dir}/`, src), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [read(path)] : [];
  });
const code = (feature: string) => files(`features/${feature}`).join("\n");

describe("opening it", () => {
  it('Given a job with no tech, when Assign is tapped on Today or Jobs, then "Who should take it?" opens', () => {
    const openers = ["board", "search"].map(code);

    for (const opener of openers) {
      expect(opener).toMatch(/import \{[^}]*\bwhoTakesItRoute\b[^}]*\} from "[./]+\/who-takes-it"/);
      expect(opener).toMatch(/whoTakesItRoute\(/);
      expect(opener).toMatch(/t\([^)]*"whoTakesIt\.assign"\)/);
    }
  });

  it("Given the route, then it is a sheet that shows the feature's screen for one job of one business", () => {
    const route = read("app/who-takes-it/[jobId].tsx");
    const line = read("app/_layout.tsx")
      .split("<Stack.Screen")
      .find((part) => part.includes('name="who-takes-it/[jobId]"'));

    expect(route).toMatch(/<WhoTakesItScreen\b/);
    expect(route).toMatch(/\bjobId\b[\s\S]*\bbusinessId\b/);
    expect(line).toContain("options={sheetOptions([0.6, 1])}");
  });

  it("Given an open job in Jobs, when the row is tapped beside Assign, then Owner job still opens: the two buttons sit side by side", () => {
    const list = code("search");
    const pressables = list.match(/<Pressable\b[\s\S]*?<\/Pressable>/g) ?? [];
    // ListRow keeps its words and its `end` side by side (ListRow.test.tsx), B505.
    const row = read("features/search/components/JobGroup.tsx").split("<ListRow")[1] ?? "";

    const nested = pressables.filter((part) => part.includes("whoTakesIt.assign"));

    expect(list).toMatch(/t\([^)]*"whoTakesIt\.assign"\)/);
    expect(list).toMatch(/router\.push\(\w+\.opens\)/);
    expect(row).toMatch(/\bonPress=/);
    expect(row).toMatch(/\bend=/);
    expect(nested).toEqual([]);
  });
});

describe("the sheet", () => {
  it('Given the sheet, then it is a SheetPage titled "Who should take it?" with Offer and Assign explained', () => {
    const words = read("i18n/en.ts");
    const sheet = code("who-takes-it");

    expect(sheet).toMatch(/<SheetPage\b/);
    expect(sheet).not.toMatch(/<Modal\b/);
    expect(words).toContain('"Who should take it?"');
    expect(words).toContain(
      "Assign gives it to one tech now. An offer goes to the first who accepts.",
    );
  });

  it("Given a result or a failure, then it is read aloud", () => {
    const sheet = code("who-takes-it");

    expect(sheet).toContain("announceForAccessibility(");
    expect(sheet).toContain('haptic("success")');
    expect(sheet).toMatch(/<FormNote[^>]*tone="error"/);
  });
});
