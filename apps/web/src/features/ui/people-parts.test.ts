// Spec: agent-os/specs/2026-12-23-1931-web-customers-team-v4 (B348): Shared parts. Customers and
// Team are drawn with `@jovi/ui/web`, so the old parts can go.
// Spec: agent-os/specs/2026-12-24-0140-web-panel-checks (B490): so are the buttons of Jobs.
// Spec: agent-os/specs/2026-12-24-0732-web-last-old-buttons (B588): and of Money, Notifications and Calendar.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { sourcesUnder } from "../../../test/react-tree";

const features = fileURLToPath(new URL("../", import.meta.url));
const OLD = /^(Table|PagingFooter|SearchBox|Pill|Button|Dialog|OverPanel|EmptyState|tableCard)$/;
/** The names an import takes from `features/ui`, by its door or a file in it. */
const FROM_UI = /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+"(?:\.\.\/)+ui(?:\/[^"]*)?"/g;

/** The old names the files of these features import, as "jobs/a.tsx: Button". */
const oldImports = (files: string[], old: RegExp) =>
  files.flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(FROM_UI)]
      .flatMap((match) => (match[1] ?? "").split(","))
      .map(
        (name) =>
          name
            .trim()
            .replace(/^type\s+/, "")
            .split(/\s+as\s+/)[0] ?? "",
      )
      .filter((name) => old.test(name))
      .map((name) => `${file.slice(features.length)}: ${name}`),
  );

it("Given the files of Customers and Team, then none imports `Table`, `PagingFooter`, `SearchBox`, `Pill`, `Button`, `Dialog`, `OverPanel`, `EmptyState` or `tableCard` from `features/ui`", () => {
  const files = ["customers", "team"].flatMap((name) => sourcesUnder(`${features}${name}`));

  const old = oldImports(files, OLD);

  expect(files.length).toBeGreaterThan(10);
  expect(old).toEqual([]);
});

it("Given the files of Jobs, then none imports `Button`, `buttonStyle` or `offStyle` from `features/ui`", () => {
  const files = sourcesUnder(`${features}jobs`);

  const old = oldImports(files, /^(Button|buttonStyle|offStyle)$/);

  expect(files.length).toBeGreaterThan(10);
  expect(old).toEqual([]);
});

it("Given the files of Money, Notifications and Calendar, then none imports `Button`, `buttonStyle` or `offStyle` from `features/ui`", () => {
  const files = ["money", "notifications", "calendar"].flatMap((name) =>
    sourcesUnder(`${features}${name}`),
  );

  const old = oldImports(files, /^(Button|buttonStyle|offStyle)$/);

  expect(files.length).toBeGreaterThan(10);
  expect(old).toEqual([]);
});
