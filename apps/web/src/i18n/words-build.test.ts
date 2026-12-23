// Spec: agent-os/specs/2026-12-23-1330-web-words-by-section (The real build). Dev and Vitest have all
// words at once, so only a real build shows a word that is missing. One build, kept in memory.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, normalizePath, type Rollup } from "vite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NAV_SECTIONS } from "../features/shell";
import { en } from "./en";

const web = fileURLToPath(new URL("../../", import.meta.url));
// As the build writes file names, on Windows too.
const src = normalizePath(join(web, "src/"));
const KEYS = Object.keys(en);
type Chunk = Rollup.OutputChunk;

let chunks: Chunk[] = [];
let first = new Set<Chunk>();

beforeAll(async () => {
  // Vitest's own "test" would put React's development build in.
  vi.stubEnv("NODE_ENV", "production");
  const { output } = (await build({
    root: web,
    configFile: join(web, "vite.config.ts"),
    mode: "production",
    logLevel: "silent",
    build: { write: false },
  })) as Rollup.RollupOutput;
  chunks = output.filter((file) => file.type === "chunk");
  first = withImports(chunks.filter((chunk) => chunk.isEntry));
}, 60_000);
afterAll(() => {
  vi.unstubAllEnvs();
});

/** The files and every file they always load. */
function withImports(start: Chunk[]): Set<Chunk> {
  const all = new Set(start);
  for (const chunk of all) {
    for (const name of chunk.imports) {
      const next = chunks.find((one) => one.fileName === name);
      if (next) all.add(next);
    }
  }
  return all;
}

const partsOf = (chunk: Chunk) =>
  Object.entries(chunk.modules).filter(([, part]) => part.renderedLength > 0);

/** The keys whose word is in the file. A word's module id ends in its key and `.js`. */
const wordsIn = (chunk: Chunk): string[] =>
  partsOf(chunk).flatMap(([id]) => {
    const key = id.match(/([\w.]+)\.js$/)?.[1];
    return key && Object.hasOwn(en, key) ? [key] : [];
  });

/** The keys our code in the file names: whole in quotes, or by the start before a `${`. */
const namedIn = (chunk: Chunk): string[] =>
  partsOf(chunk).flatMap(([id, part]) => {
    if (!id.startsWith(src) || id.startsWith(`${src}i18n/en.ts`)) return [];
    const code = part.code ?? "";
    const whole = [...code.matchAll(/(["'`])([\w.]+)\1/g)].map((match) => match[2] ?? "");
    const starts = [...code.matchAll(/`([\w.]*\.[\w.]*)\$\{/g)].map((match) => match[1] ?? "");
    return [
      ...whole.filter((key) => Object.hasOwn(en, key)),
      ...KEYS.filter((key) => starts.some((start) => key.startsWith(start))),
    ];
  });

/** The words that are there once the file runs: its own, those it always loads, the first load. */
const readyWith = (chunk: Chunk) => new Set([...first, ...withImports([chunk])].flatMap(wordsIn));

const theFile = (what: string, is: (chunk: Chunk) => boolean): Chunk => {
  const chunk = chunks.find(is);
  if (!chunk) throw new Error(`No built file for ${what}`);
  return chunk;
};
const pageFile = (page: string) =>
  theFile(page, (chunk) => chunk.facadeModuleId === `${src}routes/pages/${page}.ts`);

describe("the web's words in the real build", () => {
  it("Given the web build, then every word of en.ts is in it exactly once", () => {
    const placed = chunks.flatMap(wordsIn);

    expect([...placed].sort()).toEqual([...KEYS].sort());
  });

  it("Given the web build, then each file, with the files it always loads and the first load, holds every word it names", () => {
    const named = chunks.flatMap(namedIn);

    const missing = chunks.flatMap((chunk) => {
      const ready = readyWith(chunk);
      return namedIn(chunk)
        .filter((key) => !ready.has(key))
        .map((key) => `${chunk.fileName}: ${key}`);
    });

    // Most words are named, so an empty list below can't come from a search that finds nothing.
    expect(new Set(named).size).toBeGreaterThan(KEYS.length * 0.9);
    expect(missing).toEqual([]);
  });

  it("Given the web build, then the first load holds no word only a section uses (money.title, estimates.title), and the words of log in and the sidebar are in it", () => {
    const sidebar = NAV_SECTIONS.map((section) => section.labelKey);
    const logIn = KEYS.filter((key) => key.startsWith("logIn."));

    const words = [...first].flatMap(wordsIn);

    expect(words).toEqual(expect.arrayContaining([...sidebar, ...logIn]));
    expect(words).not.toContain("money.title");
    expect(words).not.toContain("estimates.title");
  });

  it("Given the New job form's own file and the page files of Team and Customers, then the words of New job and of the job panel are there with them", () => {
    const form = theFile("the New job form", (chunk) =>
      partsOf(chunk).some(([id]) => id.endsWith("/new-job/components/NewJobForm.tsx")),
    );
    const newJob = KEYS.filter((key) => key.startsWith("newJob."));
    const jobPanel = KEYS.filter((key) => key.startsWith("jobs.panel."));

    const withForm = readyWith(form);
    const withTeam = readyWith(pageFile("team"));
    const withCustomers = readyWith(pageFile("customers"));

    expect(newJob.length * jobPanel.length).toBeGreaterThan(0);
    expect(newJob.filter((key) => !withForm.has(key))).toEqual([]);
    expect(jobPanel.filter((key) => !withTeam.has(key))).toEqual([]);
    expect(jobPanel.filter((key) => !withCustomers.has(key))).toEqual([]);
  });
});
