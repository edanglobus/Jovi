// Metro's Babel step without the API's docs (B624): the contract's summaries, `when` lines and
// `.describe()` texts are for openapi.yaml, nothing on the phone reads them, and they took 90 KB.
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";

const here = createRequire(import.meta.url);
const expo = createRequire(realpathSync(here.resolve("expo/package.json")));
const before = expo("@expo/metro-config/babel-transformer");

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

export const transform = (input) =>
  before.transform(
    isContract(input.filename)
      ? { ...input, plugins: [...(input.plugins ?? []), withoutDocs] }
      : input,
  );

/** Expo skips Babel for files that need none of ours. */
export const isDefaultConfig = (input) =>
  !isContract(input.filename) && before.isDefaultConfig(input);

export const getCacheKey = (options) =>
  createHash("sha1")
    .update(before.getCacheKey(options))
    .update(readFileSync(here.resolve("./without-api-docs.js")))
    .digest("hex");
