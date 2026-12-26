// Spec: agent-os/specs/2026-12-21-0230-job-type-tech-share-phone (B299), "Reuse and text".
// The share-only sheet is `JobTypeSheet` since B582.
// File guard (the mobile tests are node only, so we read files instead of rendering).
import { describe, expect, it } from "vitest";

interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;

const mobileRoot = new URL("../../../", import.meta.url);
const uiRoot = new URL("../../../../../packages/ui/", import.meta.url);
const read = (root: URL, path: string) =>
  fs.existsSync(new URL(path, root)) ? fs.readFileSync(new URL(path, root), "utf8") : "";

const NEW_FILES = [
  "src/features/business-settings/screens/JobTypesScreen.tsx",
  "src/features/business-settings/components/JobTypeSheet.tsx",
];

describe("Reuse and text", () => {
  it("Given Owner job's Tech share sheet (B187), when it uses `ShareChoices` from `@jovi/ui`, then its B187 tests pass unchanged", () => {
    const index = read(uiRoot, "src/index.ts");
    const story = read(uiRoot, "src/components/ShareChoices.stories.tsx");
    const sheet = read(mobileRoot, "src/features/owner-job/components/TechShareSheet.tsx");

    expect(index).toMatch(
      /export \{[^}]*\bShareChoices\b[^}]*\} from "\.\/components\/ShareChoices"/,
    );
    expect(story).not.toBe("");
    expect(sheet).toMatch(/import \{[^}]*\bShareChoices\b[^}]*\} from "@jovi\/ui"/);
  });

  it("Given the new screen and sheet, then every word comes from `t()` (keys in `src/i18n/en.ts`) and every color and space from `@jovi/ui` tokens", () => {
    const files = NEW_FILES.map((path) => ({ path, text: read(mobileRoot, path) }));

    const missing = files.filter((file) => file.text === "").map((file) => file.path);
    const rawText = files.filter((file) => />\s*[A-Za-z][^<{]*</.test(file.text));
    const rawColor = files.filter((file) => /#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(file.text));
    const rawSpace = files.filter((file) => /\b(?:padding|margin|gap)\w*:\s*\d/.test(file.text));
    const noTokens = files.filter((file) => !/from "@jovi\/ui"/.test(file.text));

    expect(missing).toEqual([]);
    expect(rawText.map((file) => file.path)).toEqual([]);
    expect(rawColor.map((file) => file.path)).toEqual([]);
    expect(rawSpace.map((file) => file.path)).toEqual([]);
    expect(noTokens.map((file) => file.path)).toEqual([]);
  });
});
