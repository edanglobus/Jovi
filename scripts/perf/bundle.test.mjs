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

// Spec: agent-os/specs/2026-12-23-0014-web-split-bundle (Build and size check)
describe("first load size", () => {
  // Loaded per test, so a missing function fails each test with its own reason.
  const measureFirstLoad = async (dist) => (await import("./bundle.mjs")).measureFirstLoad(dist);
  const entry = "import './vendor-def.js';\n".repeat(40);
  const vendor = "export const vendor = 1;\n".repeat(60);
  const css = ".btn { color: red; }\n".repeat(30);
  /** The page as Vite writes it, with other links a first load does not count as code. */
  const page = `<!doctype html>
<html lang="en">
  <head>
    <link rel="icon" type="image/svg+xml" href="/app-mark.svg" />
    <link rel="preload" href="/fonts/inter.woff2" as="font" type="font/woff2" crossorigin />
    <script type="module" crossorigin src="/assets/index-abc.js"></script>
    <link rel="modulepreload" crossorigin href="/assets/vendor-def.js">
    <link rel="stylesheet" crossorigin href="/assets/index-abc.css">
  </head>
  <body><div id="root"></div></body>
</html>`;

  it("Given a build folder, when the first load is measured, then it is the gzip size of the script, `modulepreload` and stylesheet files `index.html` names, and no section file", async () => {
    const dist = makeDist({
      "index.html": page,
      "app-mark.svg": "<svg></svg>",
      "fonts/inter.woff2": Buffer.alloc(1234, 7),
      "assets/index-abc.js": entry,
      "assets/vendor-def.js": vendor,
      "assets/index-abc.css": css,
      "assets/money-ghi.js": "export const section = 1;\n".repeat(90),
      "assets/money-ghi.css": ".section { color: blue; }\n".repeat(90),
    });

    const bytes = await measureFirstLoad(dist);

    assert.equal(bytes, gz(entry) + gz(vendor) + gz(css));
  });

  it("Given an `index.html` that names a missing file, or no script, when measured, then it fails and says so", async () => {
    const missingFile = makeDist({
      "index.html": page,
      "assets/index-abc.js": entry,
      "assets/index-abc.css": css,
    });
    const noScript = makeDist({
      "index.html": page.replace(/<script.*<\/script>/, ""),
      "assets/vendor-def.js": vendor,
      "assets/index-abc.css": css,
    });

    await assert.rejects(measureFirstLoad(missingFile), /vendor-def\.js/);
    await assert.rejects(measureFirstLoad(noScript), /no script/i);
  });
});
