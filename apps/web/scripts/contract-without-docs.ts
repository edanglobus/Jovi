// Build only: the API contract without the words that are only for its docs page (`summary`, `when`,
// `.describe`), about 19 KB gzip of every first load (B896). The web reads none of them. The API keeps them.
import { join } from "node:path";
import { type ESTree, normalizePath, type Plugin, parseSync, Visitor } from "vite";

const DOCS = new Set(["summary", "when", "noBusinessCheck"]);

type Cut = { start: number; end: number; put: string };

/** Words only: a text, a template with nothing in it, or a few of them added up. */
function isText(node: ESTree.Argument | undefined): boolean {
  if (node?.type === "Literal") return typeof node.value === "string";
  if (node?.type === "TemplateLiteral") return node.expressions.length === 0;
  if (node?.type !== "BinaryExpression" || node.operator !== "+") return false;
  return isText(node.left as ESTree.Argument) && isText(node.right);
}

export function withoutDocs(file: string, code: string): string {
  const cuts: Cut[] = [];
  new Visitor({
    Property({ key, value }) {
      if (key.type === "Identifier" && DOCS.has(key.name) && isText(value as ESTree.Argument)) {
        cuts.push({ start: value.start, end: value.end, put: '""' });
      }
    },
    CallExpression({ callee, arguments: args, end }) {
      if (callee.type !== "MemberExpression" || callee.property.type !== "Identifier") return;
      if (callee.property.name !== "describe" || args.length !== 1 || !isText(args[0])) return;
      cuts.push({ start: callee.object.end, end, put: "" });
    },
  }).visit(parseSync(file, code).program);
  // From the end, so the places before a cut stay right. The lines of a cut stay too, for the lines of an error.
  return cuts
    .sort((a, b) => b.start - a.start)
    .reduce((text, { start, end, put }) => {
      const lines = text.slice(start, end).replace(/[^\n]/g, "");
      return `${text.slice(0, start)}${put}${lines}${text.slice(end)}`;
    }, code);
}

export function contractWithoutDocs(webDir: string): Plugin {
  const contract = normalizePath(join(webDir, "../../packages/shared/src/contract/"));
  return {
    name: "jovi-contract-without-docs",
    apply: "build",
    // Before the types are taken out, as the files are written.
    enforce: "pre",
    transform: (code, id) =>
      id.startsWith(contract) && id.endsWith(".ts")
        ? { code: withoutDocs(id, code), map: null }
        : null,
  };
}
