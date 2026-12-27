// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283): personName and the old fallbacks.
import { commonErrorCodes, PRODUCT_NAME, statusTexts } from "@jovi/shared";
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

// Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481)
describe("job status words", () => {
  it("Given this app's `en.ts`, when it is read, then every `status.*` word is the shared list's", () => {
    const own = Object.entries(en).filter(([key]) => key.startsWith("status."));

    expect(statusTexts).toBeDefined();
    expect(Object.fromEntries(own)).toEqual(statusTexts);
  });

  it("Given this app's `en.ts`, when it is read, then no other key of a job's status says Unassigned, Scheduled, Working, On site or Sent to techs (Insights names the tech of jobs with none, not a status)", () => {
    const oldWord = /unassigned|^(scheduled|working|on site|sent to techs)$/i;

    const found = Object.entries(en).filter(([, text]) =>
      (typeof text === "string" ? [text] : Object.values(text)).some((one) => oldWord.test(one)),
    );

    expect(found.map(([key]) => key)).toEqual(["insights.unassigned"]);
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

// Spec: agent-os/specs/2026-12-25-1831-time-limit-and-offline (B604)
describe("words after a write with no answer", () => {
  it("Given a new job that was created and whose send or assign got no answer, then the phone says it can't tell if it went out", () => {
    const said = [t("newJob.offers.offline"), t("newJob.assign.offline", { name: "Mike" })];

    expect(said).toEqual([
      "The job was created, but we can't tell if the offers went out: no connection.",
      "The job was created, but we can't tell if Mike got it: no connection.",
    ]);
  });

  it("Given a cancel, a customer edit, a join, a hand back or an estimate save on the phone with no answer, then the words of `shape.md` show and none says that nothing was sent or saved", () => {
    const said = [
      t("board.cancel.offline"),
      t("customers.edit.offline"),
      t("team.join.offlineJoin"),
      t("techJob.handBack.offline.body"),
      t("priced.noInternet"),
    ];

    expect(said).toEqual([
      "The job isn't canceled until this goes through. Try again when you're back online.",
      "No connection, so we can't tell if it saved. Try again.",
      "No connection, so we can't tell if you joined. Try again when you're back online.",
      "The job is still yours until this goes through. Try again when you're back online.",
      "No internet. Try again when you're back online",
    ]);
  });
});
