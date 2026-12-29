// B928, spec 2026-12-28-1400-servlex-look: the chips of Jobs' filters and of a job's length in the new look.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { cssRules } from "../../../test/css-rules";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

it("Given the new look, then a chip has no line and a picked one is solid blue; without it each keeps today's color", () => {
  const rule = cssRules(new URL("./ui.css", import.meta.url).pathname).find(
    ({ selector }) => selector === '[data-new-look="on"]',
  );
  expect(rule?.body.get("--chip-line")).toBe("transparent");
  expect(rule?.body.get("--chip-on-fill")).toBe("var(--color-action-primary)");
  expect(rule?.body.get("--chip-on-text")).toBe("var(--color-text-on-action)");

  // White buttons on white would read as plain words.
  expect(rule?.body.get("--free-techs-fill")).toBe("none");
  expect(read("../jobs/components/TechBusyDialog.tsx")).toContain(
    "var(--free-techs-fill, var(--color-soft))",
  );

  for (const looks of ["../jobs/components/looks.ts", "../new-job/components/looks.ts"]) {
    expect(read(looks)).toContain("var(--chip-line, var(--color-separator))");
    expect(read(looks)).toContain("var(--chip-on-fill, var(--color-accent-soft))");
    expect(read(looks)).toContain("var(--chip-on-text, var(--color-accent))");
  }
});
