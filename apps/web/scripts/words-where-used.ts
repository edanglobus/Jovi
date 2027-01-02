// Build only: puts each word of src/i18n/en.ts in the file that names it, so the first load doesn't
// carry every section's words (B518). The dev server and the tests don't use it: they have all words.
import { join, sep } from "node:path";
import {
  type ESTree,
  normalizePath,
  type Plugin,
  parseSync,
  type ResolvedConfig,
  type Rollup,
  runnerImport,
  Visitor,
} from "vite";

/** Most words the first load may hold. 260 when it was made: over it, a section slipped in. */
export const MAX_FIRST_LOAD_WORDS = 300;

const WORD = "?word=";

/** Run, not only read: `en.ts` also takes words from lists in `@jovi/shared`. */
async function readWords(file: string, { root, resolve }: ResolvedConfig) {
  const { module } = await runnerImport<{ en: Record<string, unknown> }>(file, {
    root,
    configFile: false,
    logLevel: "silent",
    resolve: { alias: resolve.alias },
  });
  return new Map(Object.entries(module.en));
}

/** True when the text around the `${}`s of a template fits a key: `${section}.title`. */
function fitsAKey(text: ESTree.TemplateLiteral, keys: string[]): boolean {
  const parts = text.quasis.map((part) => part.value.cooked ?? "");
  // `${user}.${business}` has only a dot, so it would fit every key.
  if (!parts.some((part) => /\.\w|\w\./.test(part))) return false;
  const shape = new RegExp(
    `^${parts.map((part) => part.replace(/[^\w]/g, "\\$&")).join("[\\w.]+")}$`,
  );
  return keys.some((key) => shape.test(key));
}

/** The keys a file names: whole in quotes, or by the start before a `${`. */
function keysNamedIn(file: string, code: string, keys: string[]): Set<string> {
  const named = new Set<string>();
  const nameWhole = (text: unknown) => {
    if (typeof text === "string" && keys.includes(text)) named.add(text);
  };
  // "jobs.status." is the start of a key, "jobs" is any text.
  const startOf = (text: ESTree.TemplateLiteral) => text.quasis[0]?.value.cooked ?? "";
  const refuse = ({ start, end }: ESTree.Span) => {
    throw new Error(
      `The build can't tell which words ${code.slice(start, end)} needs. Start the key with its section, like \`jobs.status.\${status}\`, or write the whole keys in a list.`,
    );
  };
  new Visitor({
    Literal: ({ value }) => nameWhole(value),
    TemplateLiteral(text) {
      const start = startOf(text);
      if (text.expressions.length === 0) nameWhole(start);
      else if (start.includes(".")) {
        for (const key of keys) if (key.startsWith(start)) named.add(key);
      } else if (fitsAKey(text, keys)) refuse(text);
    },
    CallExpression({ callee, arguments: [key] }) {
      if (callee.type !== "Identifier" || callee.name !== "t") return;
      if (key?.type !== "TemplateLiteral" || key.expressions.length === 0) return;
      if (!startOf(key).includes(".")) refuse(key);
    },
  }).visit(parseSync(file, code).program);
  return named;
}

/** The files the page always loads: the entry and all it imports. */
function firstLoadOf(bundle: Rollup.OutputBundle): Set<Rollup.OutputChunk> {
  const chunks = Object.values(bundle).filter((file) => file.type === "chunk");
  const first = new Set(chunks.filter((chunk) => chunk.isEntry));
  for (const { imports } of first) {
    for (const chunk of chunks) if (imports.includes(chunk.fileName)) first.add(chunk);
  }
  return first;
}

function countBySection(keys: string[]): string {
  const counts = new Map<string, number>();
  for (const key of keys) {
    const section = key.split(".")[0] ?? key;
    counts.set(section, (counts.get(section) ?? 0) + 1);
  }
  const most = [...counts].sort(([, a], [, b]) => b - a);
  return most.map(([section, count]) => `${section} ${count}`).join(", ");
}

export function wordsWhereUsed(webDir: string): Plugin {
  const src = normalizePath(join(webDir, `src${sep}`));
  // Shared code that names words itself (B461, B465). Not all of the package: a list of words is no use of them.
  const shared = [
    "insights/owner-insights.ts",
    "insights/returning-customers.ts",
    "day-card.ts",
    "money-alone.ts",
    "job-steps.ts",
    "job-page.ts",
    "close-words.ts",
    "open-job-money.ts",
  ].map((file) => normalizePath(join(webDir, "../../packages/shared/src", file)));
  const enFile = `${src}i18n/en.ts`;
  const wordStart = `${enFile}${WORD}`;
  let config: ResolvedConfig;
  let words = new Map<string, unknown>();
  let keys: string[] = [];

  const wordsIn = (chunk: Rollup.OutputChunk) =>
    chunk.moduleIds
      .filter((id) => id.startsWith(wordStart))
      .map((id) => id.slice(wordStart.length, -".js".length));

  return {
    name: "jovi-words-where-used",
    apply: "build",
    // Before the build changes the code, so keys are read as they are written.
    enforce: "pre",
    configResolved(resolved) {
      config = resolved;
    },
    async buildStart() {
      words = await readWords(enFile, config);
      keys = [...words.keys()];
    },
    // The build may drop a file that only does work on import, unless told not to.
    resolveId: (id) => (id.startsWith(wordStart) ? { id, moduleSideEffects: true } : null),
    load(id) {
      if (!id.startsWith(wordStart)) return null;
      // Ends in .js: `jobs.close.less` alone reads as a stylesheet.
      const key = id.slice(wordStart.length, -".js".length);
      const code = `import { en } from ${JSON.stringify(enFile)};
en[${JSON.stringify(key)}] = ${JSON.stringify(words.get(key))};`;
      return { code, moduleType: "js", moduleSideEffects: true };
    },
    transform(code, id) {
      if (id === enFile) return { code: "export const en = {};", map: null };
      if (!shared.includes(id) && (!id.startsWith(src) || !/\.tsx?$/.test(id))) return null;
      const named = keysNamedIn(id, code, keys);
      if (named.size === 0) return null;
      const imports = [...named].map((key) => `import ${JSON.stringify(`${wordStart}${key}.js`)};`);
      // On the first line, so the lines of an error stay right.
      return { code: `${imports.join("")}${code}`, map: null };
    },
    generateBundle(_options, bundle) {
      const placed = new Set(
        Object.values(bundle).flatMap((file) => (file.type === "chunk" ? wordsIn(file) : [])),
      );
      const unused = keys.filter((key) => !placed.has(key));
      if (unused.length > 0) {
        this.error(
          `No file of the app (tests don't count) names these words of en.ts: ${unused.join(", ")}. Delete them, or name them whole or by their start, like t(\`jobs.status.\${status}\`).`,
        );
      }
      const first = [...firstLoadOf(bundle)].flatMap(wordsIn);
      if (first.length > MAX_FIRST_LOAD_WORDS) {
        this.error(
          `The first load holds ${first.length} words, over the limit of ${MAX_FIRST_LOAD_WORDS}: ${countBySection(first)}. Load the new code with its section (apps/web/AGENTS.md).`,
        );
      }
    },
  };
}
