// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283): personName and the old fallbacks.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { en } from "./en";
import { personName, t } from "./index";

describe("web text", () => {
  it("Given the web's English text, then every key has a non-empty word", () => {
    for (const [key, word] of Object.entries(en)) expect(word, key).not.toBe("");
  });

  it("Given a key, when t is called, then the English text comes back; a wrong key fails typecheck", () => {
    expect(t("app.name")).toBe(en["app.name"]);
    // @ts-expect-error a key that is not in en.ts fails typecheck
    expect(t("app.nope")).toBe("app.nope");
  });
});

const srcRoot = fileURLToPath(new URL("../", import.meta.url));

/** Source files under src, tests left out (they may name the old words). */
const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });

describe("product name", () => {
  // Spec: agent-os/specs/2026-12-22-2200-servlex-name.
  it("Given the web's page and its English text, then the tab title and the logo are PRODUCT_NAME and no text says Jovi", () => {
    const page = readFileSync(join(srcRoot, "../index.html"), "utf8");

    expect(page).toContain(`<title>${PRODUCT_NAME}</title>`);
    expect(t("shell.logo")).toBe(PRODUCT_NAME);
    expect(JSON.stringify(en)).not.toMatch(/jovi/i);
  });
});

describe("personName", () => {
  it('Given the web, when `personName` gets a name, then it answers that name; when it gets null, then it answers "Removed person"', () => {
    const named = personName("Dani");
    const removed = personName(null);

    expect(named).toBe("Dani");
    expect(removed).toBe("Removed person");
    expect(removed).toBe(t("person.removed"));
  });

  it('Given the empty name the calendar answers for a removed person, then `personName` answers "Removed person"', () => {
    expect(personName("")).toBe("Removed person");
  });

  it("Given each app's source, when it is searched, then no `formerTech` key or feature-local `techName` fallback is left", () => {
    // Built from parts so this file never matches its own search.
    const oldKey = ["former", "Tech"].join("");
    const localFallback = /\b(?:const|function)\s+techName\s*(?:=\s*\(|\()/;

    const found = sourceFiles(srcRoot).filter((path) => {
      const text = readFileSync(path, "utf8");
      return text.includes(oldKey) || localFallback.test(text);
    });

    expect(found.map((path) => path.slice(srcRoot.length))).toEqual([]);
  });
});
