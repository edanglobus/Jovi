// Web bundle size from a built dist/assets: JS and CSS raw and gzip, fonts on their own.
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
