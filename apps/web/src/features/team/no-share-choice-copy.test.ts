// Spec: agent-os/specs/2026-12-20-2146-web-team-shared-share-choice (B308): team takes
// `ShareChoice` and `percentBody` from the `features/ui` door, never its own copy.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { sourcesUnder } from "../../../test/react-tree";

const teamRoot = fileURLToPath(new URL("./", import.meta.url));
const uiDoor = fileURLToPath(new URL("../ui", import.meta.url));

/** A `ShareChoice` type or a `percentBody` function declared in the file itself. */
const OWN_COPY =
  /\btype\s+ShareChoice\s*=|\binterface\s+ShareChoice\b|\b(const|function|let)\s+percentBody\b/;

/** Where each named import comes from, resolved to an absolute path for relative ones. */
const importSources = (file: string): Map<string, string> => {
  const sources = new Map<string, string>();
  const text = readFileSync(file, "utf8");
  for (const [, names = "", from = ""] of text.matchAll(
    /import\s*\{([^}]*)\}\s*from\s*"([^"]+)"/g,
  )) {
    const path = from.startsWith(".") ? resolve(dirname(file), from) : from;
    for (const name of names.split(",")) {
      const clean = name.replace(/^\s*type\s+/, "").trim();
      if (clean) sources.set(clean, path);
    }
  }
  return sources;
};

describe("team uses the shared share choice (B308)", () => {
  it("Given the non-test `.ts` and `.tsx` files in `apps/web/src/features/team`, when they are searched for a `ShareChoice` type or a `percentBody` function of their own, then none is found", () => {
    const files = sourcesUnder(teamRoot).filter((file) => /\.tsx?$/.test(file));

    const copies = files
      .filter((file) => OWN_COPY.test(readFileSync(file, "utf8")))
      .map((file) => file.slice(teamRoot.length));

    expect(files.length).toBeGreaterThan(0);
    expect(copies).toEqual([]);
  });

  it("Given the team files that use `ShareChoice` or `percentBody` (`member.ts`, `hooks/use-member.ts`), when their imports are read, then both come from the `features/ui` door", () => {
    const users = ["member.ts", "hooks/use-member.ts"];

    const sources = users.map((file) => {
      const imports = importSources(resolve(teamRoot, file));
      return {
        file,
        ShareChoice: imports.get("ShareChoice"),
        percentBody: imports.get("percentBody"),
      };
    });

    expect(sources).toEqual(
      users.map((file) => ({ file, ShareChoice: uiDoor, percentBody: uiDoor })),
    );
  });
});
