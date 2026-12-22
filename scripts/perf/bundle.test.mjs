import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { gzipSync } from "node:zlib";
import { measureBundle } from "./bundle.mjs";

function makeDist(files) {
  const dist = mkdtempSync(join(tmpdir(), "perf-dist-"));
  for (const [name, content] of Object.entries(files)) {
    const path = join(dist, name);
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, content);
  }
  return dist;
}

const gz = (text) => gzipSync(Buffer.from(text)).length;

describe("bundle size", () => {
  it("given a web dist with JS, CSS, font, image and .map files in assets, when the bundle is measured, then it answers raw and gzip bytes for JS and for CSS, font bytes on their own, and the file count; .map files and images are not counted", () => {
    const jsA = "export const a = 1;\n".repeat(40);
    const jsB = "console.log('jovi');\n".repeat(25);
    const css = ".btn { color: #1f6feb; }\n".repeat(30);
    const font = Buffer.alloc(1234, 7);
    const dist = makeDist({
      "index.html": "<html></html>",
      "assets/index-abc.js": jsA,
      "assets/login-def.js": jsB,
      "assets/index-abc.css": css,
      "assets/inter-400.woff2": font,
      "assets/logo.png": Buffer.alloc(5000, 1),
      "assets/icon.svg": "<svg></svg>",
      "assets/index-abc.js.map": "x".repeat(9000),
      "assets/index-abc.css.map": "y".repeat(9000),
    });

    const size = measureBundle(dist);

    assert.equal(size.jsRawBytes, Buffer.byteLength(jsA) + Buffer.byteLength(jsB));
    assert.equal(size.jsGzipBytes, gz(jsA) + gz(jsB));
    assert.equal(size.cssRawBytes, Buffer.byteLength(css));
    assert.equal(size.cssGzipBytes, gz(css));
    assert.equal(size.fontBytes, 1234);
    assert.equal(size.fileCount, 4);
  });

  it("given a dist with no assets folder, when the bundle is measured, then it fails with a message that names the missing folder and nothing is written", () => {
    const dist = makeDist({ "index.html": "<html></html>" });

    assert.throws(
      () => measureBundle(dist),
      (error) => {
        assert.match(
          error.message,
          new RegExp(join(dist, "assets").replaceAll(/[.*+?^${}()|[\]\\/]/g, "\\$&")),
        );
        return true;
      },
    );

    assert.deepEqual(readdirSync(dist), ["index.html"]);
  });
});
