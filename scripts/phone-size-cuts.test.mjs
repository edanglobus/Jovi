// Specs: agent-os/specs/2026-12-23-0851-phone-app-size (B515) and 2026-12-23-1431-phone-auth-client
// (B530): what is left out of the phone app.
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
const ENGLISH = join(zod, "v4/locales/en.js");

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

/** Every TypeScript file that can reach the phone: its own code, `@jovi/ui` and `@jovi/shared`. */
const phoneCode = () =>
  ["apps/mobile/src", "packages/ui/src", "packages/shared/src"].flatMap((source) =>
    readdirSync(join(root, source), { recursive: true })
      .filter((path) => /\.tsx?$/.test(path))
      .map((path) => join(source, path)),
  );

/** A package with its own list of languages, outside the repo. */
function otherPackage(name) {
  const home = join(folder, "node_modules", name);
  for (const path of ["package.json", "lib/main.js", "locales/index.js", "locales/en.js"]) {
    mkdirSync(dirname(join(home, path)), { recursive: true });
    writeFileSync(join(home, path), path.endsWith(".json") ? "{}" : "");
  }
  return join(home, "lib/main.js");
}

/** Every import of zod's language list in zod's own files, by the name zod itself uses today. */
function languageListImports() {
  return (
    readdirSync(zod, { recursive: true })
      .filter((path) => path.endsWith(".js") && !path.split(/[\\/]/).includes("locales"))
      .flatMap((path) => {
        const asker = join(zod, path);
        const code = readFileSync(asker, "utf8");
        return [...code.matchAll(/^(?:import|export)\b([^"';]*)\bfrom\s*["']([^"']+)["']/gm)]
          .filter(([, names, name]) => /\blocales\b/.test(`${names} ${name}`))
          .map(([, , name]) => ({ asker, name }));
      })
      // English alone (also zod 3's) is not the list.
      .filter(({ name }) => !name.endsWith("/en.js"))
  );
}

describe("zod's languages on the phone", () => {
  it("Given zod's own files, when each import of its language list is read and asked from the phone's Metro config on iOS and Android, then at least one is found and every one gets zod's English file only", () => {
    const imports = languageListImports();

    const answers = PLATFORMS.flatMap((platform) =>
      imports.map(({ asker, name }) => ({
        asked: `${name} from ${asker} on ${platform}`,
        answer: phoneResolve(asker, name, platform),
      })),
    );

    assert.ok(imports.length > 0, "zod's language list was not found: read how zod loads it now");
    for (const { asked, answer } of answers) {
      assert.deepEqual(answer, { type: "sourceFile", filePath: ENGLISH }, asked);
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

    const found = phoneCode().filter((path) => usesLocales(readFileSync(join(root, path), "utf8")));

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

describe("only Supabase's auth client on the phone", () => {
  /** The Supabase packages a file loads: `from`, a bare `import`, `import()` or `require()`. */
  const supabasePackages = (code) => [
    ...new Set(
      [
        ...code.matchAll(/\b(?:from|import|require)\s*\(?\s*["'](@supabase\/[^"'/]+)[^"']*["']/g),
      ].map(([, name]) => name),
    ),
  ];

  it("Given the code of the phone app, `@jovi/ui` and `@jovi/shared` without its tests, when it is scanned, then nothing imports `@supabase/supabase-js`, and only `supabase-auth-client.ts` imports `@supabase/auth-js`", () => {
    const files = phoneCode().filter((path) => !/\.test\.tsx?$/.test(path));

    const found = files.flatMap((path) =>
      supabasePackages(readFileSync(join(root, path), "utf8")).map((name) => `${path}: ${name}`),
    );

    assert.deepEqual(found, [
      "apps/mobile/src/features/auth/supabase-auth-client.ts: @supabase/auth-js",
    ]);
    // The scan itself works: it sees each way to load a package.
    for (const code of [
      'import { createClient } from "@supabase/supabase-js";',
      'import "@supabase/supabase-js/tracing";',
      'const client = await import("@supabase/supabase-js");',
      'const { createClient } = require("@supabase/supabase-js");',
    ]) {
      assert.deepEqual(supabasePackages(code), ["@supabase/supabase-js"], code);
    }
  });

  it("Given the phone's and the web's installed packages, when they are read, then the phone's `@supabase/auth-js` is the exact version the web's supabase-js uses", () => {
    const installed = (folder, name) =>
      realpathSync(join(folder, "node_modules", name, "package.json"));
    const read = (path) => JSON.parse(readFileSync(path, "utf8"));

    const onPhone = read(installed(mobile, "@supabase/auth-js")).version;
    const webClient = installed(join(root, "apps/web"), "@supabase/supabase-js");
    const onWeb = read(createRequire(webClient).resolve("@supabase/auth-js/package.json")).version;

    assert.equal(onPhone, onWeb);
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

describe("the mascot's pictures", () => {
  it("Given the pictures the app holds, when they are read, then each is a WebP and all of them stay under 120 KB", () => {
    const door = join(mobile, "src/features/brand/Mascot.tsx");
    const paths = [...readFileSync(door, "utf8").matchAll(/require\("([^"]+)"\)/g)].map(
      (m) => m[1],
    );

    assert.ok(paths.length > 0);
    let bytes = 0;
    for (const path of paths) {
      assert.match(path, /\.webp$/);
      bytes += readFileSync(join(dirname(door), path)).length;
    }
    assert.ok(bytes < 120_000, `${bytes} bytes`);
  });
});
