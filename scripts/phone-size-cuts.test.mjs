// Spec: agent-os/specs/2026-12-23-0851-phone-app-size (B515): what is left out of the phone app.
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const mobile = join(root, "apps/mobile");
const fromMobile = createRequire(join(mobile, "package.json"));
const zod = dirname(realpathSync(fromMobile.resolve("zod/package.json")));

// Uniwind reads `cssEntryFile` from the folder Metro runs in.
process.chdir(mobile);

const folder = realpathSync(mkdtempSync(join(tmpdir(), "jovi-phone-size-")));
after(() => rmSync(folder, { recursive: true, force: true }));

const PLATFORMS = ["ios", "android"];

/** What a file gets with no config of ours. */
const plainResolve = (context, name) => ({
  type: "sourceFile",
  filePath: realpathSync(createRequire(context.originModulePath).resolve(name)),
});

/** What the phone's Metro config gives `originModulePath` for `name`. */
function phoneResolve(originModulePath, name, platform) {
  const loaded = fromMobile(join(mobile, "metro.config.js"));
  const { resolver } = loaded.default ?? loaded;
  return resolver.resolveRequest(
    { originModulePath, resolveRequest: plainResolve },
    name,
    platform,
  );
}

/** A package with its own list of languages, outside the repo. */
function otherPackage(name) {
  const home = join(folder, "node_modules", name);
  for (const path of ["package.json", "lib/main.js", "locales/index.js", "locales/en.js"]) {
    mkdirSync(dirname(join(home, path)), { recursive: true });
    writeFileSync(join(home, path), path.endsWith(".json") ? "{}" : "");
  }
  return join(home, "lib/main.js");
}

describe("zod's languages on the phone", () => {
  it("Given the phone's Metro config, when zod asks for its language list on iOS or Android, then it gets zod's English file only", () => {
    const askers = ["v4/classic/external.js", "v4/core/index.js", "v4/mini/external.js"];

    for (const platform of PLATFORMS) {
      for (const asker of askers) {
        const answer = phoneResolve(join(zod, asker), "../locales/index.js", platform);

        assert.equal(answer.type, "sourceFile");
        assert.equal(answer.filePath, join(zod, "v4/locales/en.js"), `${asker} on ${platform}`);
      }
    }
  });

  it("Given the phone's Metro config, when zod asks for `../locales/en.js`, or another package asks for `../locales/index.js`, then the answer is the same as without the cut", () => {
    const asked = [
      [join(zod, "v4/classic/schemas.js"), "../locales/en.js"],
      [otherPackage("dates"), "../locales/index.js"],
      // A name that only starts or ends like zod's.
      [otherPackage("zod-forms"), "../locales/index.js"],
      [otherPackage("my-zod"), "../locales/index.js"],
    ];

    for (const platform of PLATFORMS) {
      for (const [originModulePath, name] of asked) {
        const answer = phoneResolve(originModulePath, name, platform);

        assert.deepEqual(answer, plainResolve({ originModulePath }, name), originModulePath);
      }
    }
  });

  it("Given the code of the phone app, `@jovi/ui` and `@jovi/shared`, when it is scanned, then nothing uses zod's `locales`", () => {
    const usesLocales = (code) =>
      /\.\s*locales\b|\[\s*["']locales["']\s*\]|["']zod\/[^"']*locales|\{[^{}]*\blocales\b[^{}]*\}\s*(=\s*z\b|from\s*["']zod)/.test(
        code,
      );
    const files = ["apps/mobile/src", "packages/ui/src", "packages/shared/src"].flatMap((source) =>
      readdirSync(join(root, source), { recursive: true })
        .filter((path) => /\.tsx?$/.test(path))
        .map((path) => join(source, path)),
    );

    const found = files.filter((path) => usesLocales(readFileSync(join(root, path), "utf8")));

    assert.deepEqual(found, []);
    // The scan itself works: it sees each way to reach them.
    for (const code of [
      "z.config(z.locales.he())",
      'import { locales, z } from "zod";',
      'import { he } from "zod/v4/locales";',
      "const { locales } = z;",
    ]) {
      assert.ok(usesLocales(code), code);
    }
  });
});

/** Width and height of a lossless WebP. Fails for any other kind of file. */
function losslessWebpSize(bytes) {
  assert.equal(bytes.toString("latin1", 0, 4), "RIFF", "not a WebP");
  assert.equal(bytes.toString("latin1", 8, 12), "WEBP", "not a WebP");
  for (let at = 12; at + 8 <= bytes.length; ) {
    const kind = bytes.toString("latin1", at, at + 4);
    const length = bytes.readUInt32LE(at + 4);
    assert.notEqual(kind, "VP8 ", "the WebP is lossy");
    if (kind === "VP8L") {
      // One signature byte, then 14 bits each of width - 1 and height - 1.
      const bits = bytes.readUInt32LE(at + 9);
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
    at += 8 + length + (length % 2);
  }
  return assert.fail("the WebP has no lossless picture");
}

describe("the welcome page's picture", () => {
  it("Given the welcome page's picture, when it is read, then it is a lossless WebP of 876 x 1849 and no PNG copy is left in `apps/mobile/assets`", () => {
    const door = join(mobile, "src/features/auth/components/pictures.ts");
    const [, path] = readFileSync(door, "utf8").match(/appToday = require\("([^"]+)"\)/);

    const size = losslessWebpSize(readFileSync(join(dirname(door), path)));

    assert.deepEqual(size, [876, 1849]);
    const assets = join(mobile, "assets");
    const copies = readdirSync(assets, { recursive: true }).filter((name) => {
      if (!name.endsWith(".png")) return false;
      const png = readFileSync(join(assets, name));
      return png.readUInt32BE(16) === 876 && png.readUInt32BE(20) === 1849;
    });
    assert.deepEqual(copies, []);
  });
});
