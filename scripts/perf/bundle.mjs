// Web bundle size from a built dist/assets: JS and CSS raw and gzip, fonts on their own;
// and the first load: what every page asks for before its own section (B484).
// Source maps and images are left out: the browser never loads maps, images are not code.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";

const fontTypes = new Set([".woff", ".woff2", ".ttf", ".otf"]);

/**
 * @param {string} dist the web build folder (apps/web/dist)
 */
export function measureBundle(dist) {
  const assets = join(dist, "assets");
  if (!existsSync(assets)) {
    throw new Error(`No ${assets} folder: run pnpm --filter @jovi/web build first.`);
  }
  const size = {
    jsRawBytes: 0,
    jsGzipBytes: 0,
    cssRawBytes: 0,
    cssGzipBytes: 0,
    fontBytes: 0,
    fileCount: 0,
  };
  for (const entry of readdirSync(assets, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const type = extname(entry.name);
    const kind = type === ".js" || type === ".mjs" ? "js" : type === ".css" ? "css" : null;
    if (!kind && !fontTypes.has(type)) continue;
    const bytes = readFileSync(join(entry.parentPath, entry.name));
    size.fileCount += 1;
    if (!kind) {
      size.fontBytes += bytes.length;
      continue;
    }
    size[`${kind}RawBytes`] += bytes.length;
    size[`${kind}GzipBytes`] += gzipSync(bytes).length;
  }
  return size;
}

/**
 * Gzip bytes of the files `index.html` names: its scripts, `modulepreload` links and stylesheets.
 * @param {string} dist the web build folder (apps/web/dist)
 */
export function measureFirstLoad(dist) {
  const page = join(dist, "index.html");
  if (!existsSync(page)) {
    throw new Error(`No ${page}: run pnpm --filter @jovi/web build first.`);
  }
  const tags = readFileSync(page, "utf8").match(/<(?:script|link)\b[^>]*>/g) ?? [];
  const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
  const scripts = tags.map((tag) => attribute(tag, "src")).filter(Boolean);
  if (scripts.length === 0) throw new Error(`${page} names no script.`);
  const links = tags
    .filter((tag) => ["modulepreload", "stylesheet"].includes(attribute(tag, "rel")))
    .map((tag) => attribute(tag, "href"));
  return [...new Set([...scripts, ...links])].reduce((sum, path) => {
    const file = join(dist, path);
    if (!existsSync(file)) throw new Error(`${page} names a missing file: ${path}`);
    return sum + gzipSync(readFileSync(file)).length;
  }, 0);
}
