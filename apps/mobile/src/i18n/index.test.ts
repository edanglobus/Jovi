// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283): personName and the old fallbacks.
import { colors, commonErrorCodes, PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { en } from "./en";
import { errorMessage, personName, t } from "./index";

describe("app text", () => {
  it("given every common error code, when the app looks it up, then the English text has a key", () => {
    for (const code of commonErrorCodes) {
      expect(Object.keys(en)).toContain(`errors.${code}`);
    }
  });

  it("given a key, when t is called, then the English text comes back", () => {
    expect(t("app.crash.title")).toBe(en["app.crash.title"]);
    // @ts-expect-error a key that is not in en.ts fails typecheck
    expect(t("app.nope")).toBe("app.nope");
  });

  it("given an unknown code, when the app turns it into text, then the API message or the general text", () => {
    expect(errorMessage({ code: "not_found", message: "x" })).toBe(en["errors.not_found"]);
    expect(errorMessage({ code: "job_already_closed", message: "Job is closed" })).toBe(
      "Job is closed",
    );
    expect(errorMessage({ code: "job_already_closed", message: "" })).toBe(en["errors.general"]);
  });
});

// The app has no @types/node (React Native types only), so type just the fs calls we use.
interface Entry {
  name: string;
  isDirectory(): boolean;
}
interface Fs {
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL, options: { withFileTypes: true }): Entry[];
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;

const srcRoot = new URL("../", import.meta.url);

/** Source files under src, tests left out (they may name the old words). */
const sourceFiles = (dir: string): string[] =>
  fs.readdirSync(new URL(dir, srcRoot), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(`${path}/`);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });

describe("product name", () => {
  // Spec: agent-os/specs/2026-12-22-2200-servlex-name.
  it("Given the phone's app.json and its English text, then the app name and every permission question say PRODUCT_NAME and no text says Jovi", () => {
    const { expo } = JSON.parse(fs.readFileSync(new URL("../app.json", srcRoot), "utf8"));
    const questions = [...JSON.stringify(expo.plugins).matchAll(/Permission":"([^"]+)"/g)];

    expect(expo.name).toBe(PRODUCT_NAME);
    expect(questions.length).toBeGreaterThan(0);
    for (const [, words] of questions) expect(words?.startsWith(`${PRODUCT_NAME} `)).toBe(true);
    expect(JSON.stringify(en)).not.toMatch(/jovi/i);
  });

  // Spec: agent-os/specs/2026-12-22-2350-logo-inside-the-apps.
  it("Given the phone's start screen in app.json, then it shows the app icon on the color of the loading screen", () => {
    const { expo } = JSON.parse(fs.readFileSync(new URL("../app.json", srcRoot), "utf8"));
    const start = expo.plugins.find(
      (one: unknown) => Array.isArray(one) && one[0] === "expo-splash-screen",
    );
    const layout = fs.readFileSync(new URL("app/_layout.tsx", srcRoot), "utf8");

    expect(start?.[1].image).toBe("./assets/splash-icon.png");
    expect(start?.[1].backgroundColor).toBe(colors.background);
    expect(layout).toContain(`<AppLogo collapsed size={${start?.[1].imageWidth}} />`);
  });
});

describe("personName", () => {
  it('Given the phone, when `personName` gets a name, then it answers that name; when it gets null, then it answers "Removed person"', () => {
    const named = personName("Dani");
    const removed = personName(null);

    expect(named).toBe("Dani");
    expect(removed).toBe("Removed person");
    expect(removed).toBe(t("person.removed"));
  });

  it("Given each app's source, when it is searched, then no `formerTech` key or feature-local `techName` fallback is left", () => {
    // Built from parts so this file never matches its own search.
    const oldKey = ["former", "Tech"].join("");
    const localFallback = /\b(?:const|function)\s+techName\s*(?:=\s*\(|\()/;

    const found = sourceFiles("").filter((path) => {
      const text = fs.readFileSync(new URL(path, srcRoot), "utf8");
      return text.includes(oldKey) || localFallback.test(text);
    });

    expect(found).toEqual([]);
  });
});
