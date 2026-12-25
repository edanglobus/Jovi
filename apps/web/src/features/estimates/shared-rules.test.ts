// Spec: agent-os/specs/2026-12-24-0643-phone-estimates, "Shared rules": the web uses the rules moved to
// `@jovi/shared` and keeps no copy. That they still work is the other tests here and in invoices, unchanged.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { sourcesUnder } from "../../../test/react-tree";

const srcRoot = fileURLToPath(new URL("../../", import.meta.url));
const MOVED = [
  "HeldEstimate",
  "countingEstimate",
  "emailMark",
  "markedEstimate",
  "withVersion",
  "hasMoved",
  "holdsBody",
];
const read = (path: string) => readFileSync(`${srcRoot}${path}`, "utf8");

describe("one copy of the estimate rules (B485)", () => {
  it("Given the web's estimate and invoice pages, when they use the moved rules, then the web has no copy of one", () => {
    const own = new RegExp(`\\b(?:const|function|type|interface) (?:${MOVED.join("|")})\\b`);
    const files = sourcesUnder(srcRoot).filter((file) => file.includes("/features/estimates/"));

    const copies = files.filter((file) => own.test(readFileSync(file, "utf8")));

    expect(files.length).toBeGreaterThan(0);
    expect(copies.map((file) => file.slice(srcRoot.length))).toEqual([]);
  });

  it("Given the web's estimate calls and `useActionKeys`, then they come from `estimateCalls` and `actionKeys`", () => {
    const calls = read("features/estimates/api.ts");
    const keys = read("features/ui/use-action-keys.ts");

    expect(calls).toMatch(/\bestimateCalls\(/);
    expect(keys).toMatch(/\bactionKeys\(/);
  });
});
