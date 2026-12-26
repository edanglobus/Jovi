// Metro's Babel step with two cuts that change nothing the app does.
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const here = createRequire(import.meta.url);
const expo = createRequire(realpathSync(here.resolve("expo/package.json")));
const before = expo("@expo/metro-config/babel-transformer");

// The API's docs (B624): the contract's summaries, `when` lines and `.describe()` texts are for
// openapi.yaml, nothing on the phone reads them, and they took 90 KB.
const isContract = (path) => /[\\/]packages[\\/]shared[\\/]src[\\/]contract[\\/]/.test(path);
const DOCS = ["summary", "when", "noBusinessCheck"];

const withoutDocs = ({ types }) => ({
  visitor: {
    // Only a written text: a schema under the same name stays.
    ObjectProperty({ node }) {
      const isText = types.isStringLiteral(node.value) || types.isTemplateLiteral(node.value);
      if (isText && DOCS.includes(node.key.name)) node.value = types.stringLiteral("");
    },
    CallExpression(path) {
      const { callee } = path.node;
      if (types.isMemberExpression(callee) && callee.property.name === "describe") {
        path.replaceWith(callee.object);
      }
    },
  },
});

// Our doors (B715): Expo writes a getter of its own for every name a door passes on, about 55
// bytes each, and `@jovi/shared` alone has 740. One loop over the names does the same.
// Metro names the app's own files from `apps/mobile`: `src/features/…`.
const isDoor = (path) =>
  /[\\/](apps[\\/]mobile|packages[\\/](shared|ui))[\\/]src[\\/](.*[\\/])?index\.ts$/.test(
    resolve(import.meta.dirname, path),
  );

/** `[file, names]` of `export { a, b } from "./file"`, or undefined for any other line. */
function passedOn(line) {
  const isPassOn = line.type === "ExportNamedDeclaration" && line.source;
  if (!isPassOn) return undefined;
  const parts = line.specifiers.filter((part) => part.exportKind !== "type");
  const names = parts.map((part) => part.exported.name);
  const isPlain = parts.every(
    ({ type, local }, at) =>
      type === "ExportSpecifier" && local.name === names[at] && local.name !== "default",
  );
  return isPlain ? [line.source.value, names] : undefined;
}

const smallDoor = ({ template }) => ({
  visitor: {
    Program(path) {
      const code = path.node.body.filter((line) => line.exportKind !== "type");
      const lines = code.map(passedOn);
      // A door with code of its own stays as it is. A line that passes on no name (`export {}`) goes.
      if (lines.length === 0 || lines.includes(undefined)) return;
      const files = lines.filter(([, names]) => names.length > 0);
      // As Expo does it: every name is there before the first file loads, for files that load each
      // other in a circle, and is read only when asked.
      path.node.body = template.statements.ast(`
        const files = [];
        Object.defineProperty(exports, "__esModule", { value: true });
        ${JSON.stringify(files.map(([, names]) => names))}.forEach((names, at) =>
          names.forEach((name) =>
            Object.defineProperty(exports, name, { enumerable: true, get: () => files[at][name] }),
          ),
        );
        ${files.map(([file], at) => `files[${at}] = require(${JSON.stringify(file)});`).join("\n")}
      `);
      path.scope.crawl();
    },
  },
});

const pluginsFor = (path) => [
  ...(isContract(path) ? [withoutDocs] : []),
  ...(isDoor(path) ? [smallDoor] : []),
];

export const transform = (input) =>
  before.transform({
    ...input,
    plugins: [...(input.plugins ?? []), ...pluginsFor(input.filename)],
  });

/** Expo skips Babel for files that need none of ours. */
export const isDefaultConfig = (input) =>
  pluginsFor(input.filename).length === 0 && before.isDefaultConfig(input);

export const getCacheKey = (options) =>
  createHash("sha1")
    .update(before.getCacheKey(options))
    .update(readFileSync(here.resolve("./smaller-code.js")))
    .digest("hex");
