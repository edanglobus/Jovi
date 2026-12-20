// B288: one "Removed person" word for every Excel sheet of the analytics module.
// Spec: agent-os/specs/2026-12-19-1200-settlement-export-removed-person
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const application = import.meta.dirname;

/** Source files of the application folder (no tests) that write the word, once per time. */
function filesWritingTheWord() {
  return readdirSync(application)
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
    .flatMap((name) => {
      const source = readFileSync(join(application, name), "utf8");
      return Array.from(source.matchAll(/Removed person/g), () => name);
    });
}

describe("sheet-cells Removed person", () => {
  it('Given the analytics application source, when it is searched, then "Removed person" is written once, in `sheet-cells.ts`, and the tech pay sheet still writes it for a null name', () => {
    const techPay = readFileSync(join(application, "export-tech-pay.ts"), "utf8");

    const found = filesWritingTheWord();

    expect(found).toEqual(["sheet-cells.ts"]);
    expect(techPay).toMatch(/import\s*\{[^}]*\bREMOVED_PERSON\b[^}]*\}\s*from\s*"\.\/sheet-cells"/);
    expect(techPay).toMatch(/\?\?\s*REMOVED_PERSON/);
  });
});
