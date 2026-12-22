import { describe, expect, it } from "vitest";

// Screens can't load in vitest, so their source is read instead.
// Spec: agent-os/specs/2026-12-22-2345-phone-intl
// The app has no Node types, so the file reader is typed by its shape.
interface Fs {
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL, options: { recursive: true; encoding: "utf8" }): string[];
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(name: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const inRepo = (path: string) => new URL(`../../../../${path}`, import.meta.url);
const FOLDERS = ["apps/mobile/src", "packages/ui/src", "packages/shared/src"];
const MISSING = [
  // Any Intl service or type but the ones Hermes has.
  /\bIntl\.(?!(?:DateTimeFormat|NumberFormat|Collator)(?:Options)?\b)\w+/g,
  // NumberFormat options iOS leaves out without an error.
  /\b(?:signDisplay|compactDisplay)\b|\bnotation: "(?:compact|engineering)"/g,
];

const missingIn = (code: string): string[] => MISSING.flatMap((use) => code.match(use) ?? []);

describe("Intl on phones", () => {
  it("given code with a missing service or option, when it is scanned, then each is found and the rest is not", () => {
    expect(missingIn('new Intl.PluralRules("en"); new Intl.Locale("en")')).toEqual([
      "Intl.PluralRules",
      "Intl.Locale",
    ]);
    expect(missingIn('{ notation: "compact", signDisplay: "always" }')).toHaveLength(2);
    expect(missingIn("Intl.DateTimeFormat() as Intl.DateTimeFormatOptions")).toEqual([]);
  });

  it("given the phone app, ui and shared code, when it is scanned, then it uses nothing the phones lack", () => {
    const files = FOLDERS.flatMap((folder) =>
      fs
        .readdirSync(inRepo(folder), { recursive: true, encoding: "utf8" })
        .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
        .map((file) => `${folder}/${file}`),
    );
    expect(files.length).toBeGreaterThan(100);

    const found = files.flatMap((file) =>
      missingIn(fs.readFileSync(inRepo(file), "utf8")).map((use) => `${file}: ${use}`),
    );

    expect(found).toEqual([]);
  });
});
