// Spec: agent-os/specs/2026-12-23-1931-web-customers-team-v4 (B348): Shared parts. Customers and
// Team are drawn with `@jovi/ui/web`, so the old parts can go.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { sourcesUnder } from "../../../test/react-tree";

const features = fileURLToPath(new URL("../", import.meta.url));
const OLD = /^(Table|PagingFooter|SearchBox|Pill|Button|Dialog|OverPanel|EmptyState|tableCard)$/;
/** The names an import takes from `features/ui`, by its door or a file in it. */
const FROM_UI = /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+"(?:\.\.\/)+ui(?:\/[^"]*)?"/g;

it("Given the files of Customers and Team, then none imports `Table`, `PagingFooter`, `SearchBox`, `Pill`, `Button`, `Dialog`, `OverPanel`, `EmptyState` or `tableCard` from `features/ui`", () => {
  const files = ["customers", "team"].flatMap((name) => sourcesUnder(`${features}${name}`));

  const old = files.flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(FROM_UI)]
      .flatMap((match) => (match[1] ?? "").split(","))
      .map(
        (name) =>
          name
            .trim()
            .replace(/^type\s+/, "")
            .split(/\s+as\s+/)[0] ?? "",
      )
      .filter((name) => OLD.test(name))
      .map((name) => `${file.slice(features.length)}: ${name}`),
  );

  expect(files.length).toBeGreaterThan(10);
  expect(old).toEqual([]);
});
