// Spec: agent-os/specs/2026-12-23-1330-web-words-by-section. Each test builds a small made-up app
// with the plugin and reads which file each word landed in.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PRODUCT_NAME } from "@jovi/shared";
import { build, type Rollup } from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { MAX_FIRST_LOAD_WORDS, wordsWhereUsed } from "./words-where-used";

const product = fileURLToPath(
  new URL("../../../packages/shared/src/constants/product.ts", import.meta.url),
);

const apps: string[] = [];
afterEach(() => {
  for (const app of apps.splice(0)) rmSync(app, { recursive: true, force: true });
});

type App = {
  /** The entries of `en`, as they stand in `en.ts`. */
  words: string;
  /** Page files, each loaded on its own. */
  pages: Record<string, string>;
  /** Code of the first load. */
  main?: string;
};

/** Writes the app to a temp folder and builds it there, not minified so words can be read. */
async function buildApp({ words, pages, main = "" }: App) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "jovi-words-")));
  apps.push(root);
  const loaders = Object.keys(pages).map((name) => `"${name}": () => import("./pages/${name}")`);
  const files: Record<string, string> = {
    "src/i18n/en.ts": `import { PRODUCT_NAME } from "@jovi/shared";
export const product = PRODUCT_NAME;
export const en = {\n${words}\n} satisfies Record<string, unknown>;
export type TextKey = keyof typeof en;`,
    "src/i18n/index.ts": `import { en } from "./en";
export const t = (key: string): unknown => (en as Record<string, unknown>)[key];`,
    "src/main.ts": `import { t } from "./i18n";
${main}
export const read = t;
export const pages = { ${loaders.join(", ")} };`,
  };
  for (const [name, code] of Object.entries(pages)) {
    files[`src/pages/${name}.ts`] = `import { t } from "../i18n";\n${code}`;
  }
  for (const [file, code] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), code);
  }

  const { output } = (await build({
    root,
    configFile: false,
    logLevel: "silent",
    resolve: { alias: { "@jovi/shared": product } },
    build: {
      minify: false,
      modulePreload: false,
      rolldownOptions: { input: join(root, "src/main.ts"), preserveEntrySignatures: "strict" },
    },
    plugins: [wordsWhereUsed(root)],
  })) as Rollup.RollupOutput;

  const chunks = output.filter((file) => file.type === "chunk");
  const withImports = (start: Rollup.OutputChunk | undefined) => {
    const all = new Set(start ? [start] : []);
    for (const chunk of all) {
      for (const name of chunk.imports) {
        const next = chunks.find((one) => one.fileName === name);
        if (next) all.add(next);
      }
    }
    return all;
  };
  const entry = chunks.find((chunk) => chunk.isEntry);
  const first = withImports(entry);
  const text = (some: Iterable<Rollup.OutputChunk>) => [...some].map((one) => one.code).join("\n");
  return {
    firstLoad: text(first),
    /** What opening a page brings on top of the first load. */
    page: (name: string) => {
      const start = chunks.find((one) => one.facadeModuleId?.endsWith(`/pages/${name}.ts`));
      if (!start) throw new Error(`No file for the page ${name}`);
      return text([...withImports(start)].filter((one) => !first.has(one)));
    },
    /** The built app itself, run in node. */
    run: () =>
      import(/* @vite-ignore */ pathToFileURL(join(root, "dist", entry?.fileName ?? "")).href),
  };
}

const failure = (app: App): Promise<string> =>
  buildApp(app).then(
    () => "the build passed",
    (error: Error) => error.message,
  );

/** The words of `all` that stand in the code. */
const found = (code: string, all: string[]) => all.filter((word) => code.includes(`"${word}"`));

describe("which words a file gets", () => {
  it("Given a file that names whole keys in quotes, when its words are looked up, then it gets those words and no other", async () => {
    const all = ["Open job", "Close job", "Call Sam", "Pay Sam"];

    const app = await buildApp({
      words: `"jobs.open": "Open job", "jobs.close": "Close job", "team.call": "Call Sam", "money.pay": "Pay Sam",`,
      pages: {
        jobs: `const ACTIONS = { call: "team.call" };
export const words = [t("jobs.open"), t(ACTIONS.call)];`,
        money: `export const words = [t("jobs.close"), t("money.pay")];`,
      },
    });

    expect(found(app.page("jobs"), all)).toEqual(["Open job", "Call Sam"]);
    expect(found(app.page("money"), all)).toEqual(["Close job", "Pay Sam"]);
    expect(found(app.firstLoad, all)).toEqual([]);
  });

  // biome-ignore lint/suspicious/noTemplateCurlyInString: the test's name quotes the code.
  it("Given a file with a key built from a start (`jobs.status.${status}`), then it gets every word with that start", async () => {
    const all = ["Brand new", "All done", "Status line"];

    const app = await buildApp({
      words: `"jobs.status.new": "Brand new", "jobs.status.done": "All done", "jobs.statusLine": "Status line",`,
      pages: {
        // biome-ignore lint/suspicious/noTemplateCurlyInString: code of the made-up app.
        jobs: "export const word = (status: string) => t(`jobs.status.${status}`);",
        other: `export const word = t("jobs.statusLine");`,
      },
    });

    expect(found(app.page("jobs"), all)).toEqual(["Brand new", "All done"]);
    expect(found(app.firstLoad, all)).toEqual([]);
  });

  it('Given a file with a text that only looks like a key ("team.manage", "jobs"), then it gets no word for it', async () => {
    const all = ["Manage more", "Open job", "Team title"];

    const app = await buildApp({
      words: `"team.manage.more": "Manage more", "jobs.open": "Open job", "team.title": "Team title",`,
      pages: {
        team: `export const action = "team.manage";
export const section = "jobs";
export const at = (day: string, time: string) => \`\${day}T\${time}\`;
export const word = t("team.title");`,
        jobs: `export const words = [t("jobs.open"), t("team.manage.more")];`,
      },
    });

    expect(found(app.page("team"), all)).toEqual(["Team title"]);
    expect(found(app.firstLoad, all)).toEqual([]);
  });

  it("Given a word with plural forms and a word that is PRODUCT_NAME, when the build places them, then they read the same as in en.ts", async () => {
    const app = await buildApp({
      words: `"jobs.count": { one: "{count} job", other: "{count} jobs" },
"app.name": PRODUCT_NAME,
"app.phone": \`Use the \${PRODUCT_NAME} phone app\`,`,
      pages: {
        jobs: `export const words = [t("jobs.count"), t("app.name"), t("app.phone")];`,
      },
    });
    const built = await app.run();
    const before = built.read("jobs.count");
    const { words } = await built.pages.jobs();

    // Not there until the page is: the build placed them with it.
    expect(before).toBeUndefined();
    expect(words).toEqual([
      { one: "{count} job", other: "{count} jobs" },
      PRODUCT_NAME,
      `Use the ${PRODUCT_NAME} phone app`,
    ]);
  });

  it("Given words en.ts takes from another list (`...statusTexts`), when the build places them, then they load with the file that names them too", async () => {
    const all = ["Brand new", "All done", "Open job"];

    const app = await buildApp({
      words: `...{ "status.new": "Brand new", "status.done": "All done" }, "jobs.open": "Open job",`,
      pages: {
        // biome-ignore lint/suspicious/noTemplateCurlyInString: code of the made-up app.
        calendar: "export const word = (status: string) => t(`status.${status}`);",
        jobs: `export const word = t("jobs.open");`,
      },
    });

    expect(found(app.page("calendar"), all)).toEqual(["Brand new", "All done"]);
    expect(found(app.firstLoad, all)).toEqual([]);
  });
});

describe("the build fails, not the screen", () => {
  it("Given a word in en.ts that no file names, when the web is built, then the build fails and names the key", async () => {
    const message = await failure({
      words: `"jobs.open": "Open job", "jobs.forgotten": "Nobody asks",`,
      pages: { jobs: `export const word = t("jobs.open");` },
    });

    expect(message).toContain("jobs.forgotten");
    expect(message).not.toContain("jobs.open");
  });

  it("Given a t() whose key starts with ${, when the web is built, then the build fails and names the file", async () => {
    const message = await failure({
      words: `"jobs.open": "Open job",`,
      pages: {
        jobs: `export const word = t("jobs.open");`,
        // biome-ignore lint/suspicious/noTemplateCurlyInString: code of the made-up app.
        guess: "export const word = (section: string) => t(`${section}.open`);",
      },
    });

    expect(message).toContain("pages/guess.ts");
  });

  it("Given a template outside t() that starts with ${ and fits a key of en.ts, when the web is built, then the build fails and names the file; one that fits no key passes", async () => {
    const appWith = (code: string): App => ({
      words: `"jobs.open": "Open job",`,
      pages: { jobs: `export const word = t("jobs.open");`, guess: code },
    });

    const fits = await failure(
      // biome-ignore lint/suspicious/noTemplateCurlyInString: code of the made-up app.
      appWith("export const key = (section: string) => `${section}.open` as const;"),
    );
    const fitsNone = await failure(
      appWith(`export const at = (day: string) => \`\${day}T12:00:00.000Z\`;
export const file = (name: string) => \`\${name}.xlsx\`;
export const place = (user: string, business: string) => \`\${user}.\${business}\`;`),
    );

    expect(fits).toContain("pages/guess.ts");
    expect(fitsNone).toBe("the build passed");
  });

  it("Given a first load with as many words as the limit, when the web is built, then it passes; one more fails with the count, the limit and the count per section", async () => {
    const inNav = 20;
    const keys = (section: string, count: number) =>
      Array.from({ length: count }, (_, index) => `${section}.w${index}`);
    const appWith = (count: number): App => {
      const first = [...keys("nav", inNav), ...keys("home", count - inNav)];
      return {
        words: [...first, "jobs.open"].map((key) => `"${key}": "Word of ${key}",`).join("\n"),
        main: `export const words = [${first.map((key) => `t("${key}")`).join(", ")}];`,
        // A page's own word is not in the count.
        pages: { jobs: `export const word = t("jobs.open");` },
      };
    };

    const atLimit = await failure(appWith(MAX_FIRST_LOAD_WORDS));
    const oneMore = await failure(appWith(MAX_FIRST_LOAD_WORDS + 1));

    expect(atLimit).toBe("the build passed");
    expect(oneMore).toMatch(new RegExp(`\\b${MAX_FIRST_LOAD_WORDS + 1}\\b`));
    expect(oneMore).toMatch(new RegExp(`\\b${MAX_FIRST_LOAD_WORDS}\\b`));
    expect(oneMore).toMatch(new RegExp(`\\bnav\\W+${inNav}\\b`));
    expect(oneMore).toMatch(new RegExp(`\\bhome\\W+${MAX_FIRST_LOAD_WORDS + 1 - inNav}\\b`));
  });
});
