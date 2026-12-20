// Spec: agent-os/specs/2026-12-19-1330-shared-is-uuid (B292): the web checks uuids with the
// shared `isUuid` from `@jovi/shared`, never its own copy of the regex. Scans all of apps/web/src.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { sourcesUnder } from "../../../test/react-tree";

const srcRoot = fileURLToPath(new URL("../../", import.meta.url));

/** The 8-4-4-4-12 shape written as a regex, e.g. [0-9a-f]{8}-[0-9a-f]{4}-...-[0-9a-f]{12}. */
const UUID_REGEX_COPY = /\{8\}-.*\{4\}-.*\{4\}-.*\{4\}-.*\{12\}/;

describe("no uuid regex copies (B292)", () => {
  it("Given the non-test `.ts` and `.tsx` files in `apps/web/src`, when they are searched for an 8-4-4-4-12 uuid regex, then none is found", () => {
    const files = sourcesUnder(srcRoot).filter((file) => /\.tsx?$/.test(file));

    const copies = files
      .filter((file) => UUID_REGEX_COPY.test(readFileSync(file, "utf8")))
      .map((file) => file.slice(srcRoot.length));

    expect(files.length).toBeGreaterThan(0);
    expect(copies).toEqual([]);
  });
});
