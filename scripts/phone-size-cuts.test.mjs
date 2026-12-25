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
import { fileURLToPath, pathToFileURL } from "node:url";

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

describe("the parts of zod the phone never calls (B575)", () => {
  const LEFT_OUT = ["./compile.js", "./from-json-schema.js"];

  it("Given zod's own doors, when they ask for the two parts, then the phone gets nothing, and zod still has both under these names", () => {
    const doors = { "./compile.js": "v4/core", "./from-json-schema.js": "v4/classic" };
    for (const [name, folderOfDoor] of Object.entries(doors)) {
      const asker = join(zod, folderOfDoor, name === "./compile.js" ? "index.js" : "external.js");
      assert.ok(readFileSync(asker, "utf8").includes(`"${name}"`), `${asker} asks for ${name}`);
      for (const platform of PLATFORMS) {
        assert.deepEqual(phoneResolve(asker, name, platform), { type: "empty" });
      }
    }
  });

  it("Given another package with a file of the same name, when it asks for it, then it gets its own", () => {
    const main = otherPackage("maker");
    for (const name of LEFT_OUT) {
      writeFileSync(join(dirname(main), name), "");
      assert.deepEqual(
        phoneResolve(main, name, "ios"),
        plainResolve({ originModulePath: main }, name),
      );
    }
  });

  it("Given zod's files that stay, when their imports are read, then only its doors ask for the two parts, and the phone never uses the door `zod/compile`", () => {
    const askers = readdirSync(zod, { recursive: true })
      .filter((path) => path.endsWith(".js"))
      .filter((path) =>
        /from\s*["'][^"']*\/(compile|from-json-schema)\.js["']/.test(
          readFileSync(join(zod, path), "utf8"),
        ),
      );

    assert.deepEqual(askers.sort(), ["compile.js", "v4/classic/external.js", "v4/core/index.js"]);
  });

  it("Given the code of the phone app, `@jovi/ui` and `@jovi/shared`, when it is scanned, then nothing uses them", () => {
    const uses =
      /\bfromJSONSchema\b|\bz\s*\.\s*compile\b|["']zod\/compile|\bcompile\b[^{}]*\}\s*from\s*["']zod/;

    const found = phoneCode().filter((path) => uses.test(readFileSync(join(root, path), "utf8")));

    assert.deepEqual(found, []);
    for (const code of [
      "z.compile(job)",
      "z.fromJSONSchema({})",
      'import { compile } from "zod";',
    ]) {
      assert.ok(uses.test(code), code);
    }
  });
});

describe("Uniwind's colors on the phone (B575)", () => {
  const uniwind = dirname(realpathSync(fromMobile.resolve("uniwind/package.json")));
  const nativeUtils = join(uniwind, "src/core/native/native-utils.ts");
  const culori = dirname(createRequire(nativeUtils).resolve("culori/package.json"));
  const ours = join(mobile, "uniwind-colors.js");
  const oursCode = readFileSync(ours, "utf8");
  const load = (path) => import(pathToFileURL(path));

  /** What our small file gives, loaded from the files Metro gives it. */
  async function small() {
    const lines = [...oursCode.matchAll(/^(?:import|export \{([^}]*)\} from) "([^"]+)";$/gm)];
    const given = {};
    for (const [, names, name] of lines) {
      const { filePath } = phoneResolve(ours, name, "ios");
      const file = await load(filePath);
      for (const part of names?.split(",") ?? []) {
        const [from, to = from] = part.trim().split(/\s+as\s+/);
        given[to] = file[from];
      }
    }
    return given;
  }

  it("Given Uniwind asks for `culori`, then the phone gets our small file, and any other package gets culori's own", () => {
    for (const platform of PLATFORMS) {
      assert.deepEqual(phoneResolve(nativeUtils, "culori", platform), {
        type: "sourceFile",
        filePath: ours,
      });
    }
    const other = join(culori, "src/index.js");
    const asked = { originModulePath: other, resolveRequest: () => "as before" };
    const { resolver } = fromMobile(join(mobile, "metro.config.js")).default;
    assert.equal(resolver.resolveRequest(asked, "culori", "ios"), "as before");
  });

  it("Given Uniwind's phone code, when its imports from culori are read, then our small file has every one", async () => {
    const native = readdirSync(join(uniwind, "src"), { recursive: true })
      .filter((path) => /\.tsx?$/.test(path) && !/(^|[\\/])(web|bundler)[\\/]/.test(path))
      .map((path) => readFileSync(join(uniwind, "src", path), "utf8"));
    const asked = native.flatMap((code) =>
      [...code.matchAll(/^import \{([^}]*)\} from ["']culori["']/gm)].flatMap(([, names]) =>
        names.split(",").map((name) => name.trim()),
      ),
    );
    const given = await small();

    assert.ok(asked.length > 0, "Uniwind's use of culori was not found: read how it works now");
    for (const name of asked) assert.equal(typeof given[name], "function", name);
  });

  it("Given colors in every CSS way of writing, when our small file and the whole of culori read, write and mix them, then the answers are the same", async () => {
    const tokens = readFileSync(join(root, "packages/tokens/src/theme.css"), "utf8");
    const ofTokens = [...tokens.matchAll(/--color-[\w-]+:\s*([^;]+);/g)].map(([, color]) => color);
    const colors = [
      ...ofTokens,
      ...["#fff", "#12345678", "red", "transparent", "rgb(1, 2, 3)", "rgba(1, 2, 3, 0.5)"],
      ...["rgb(10% 20% 30% / 40%)", "hsl(210, 50%, 40%)", "hsl(210 50% 40% / 0.2)"],
      ...["hwb(120 10% 20%)", "lab(50% 20 -30)", "lch(50% 30 200)", "oklab(0.6 0.1 -0.1)"],
      ...["oklch(62% 0.2 250 / 0.5)", "color(display-p3 0.2 0.4 0.9)", "color(srgb 1 0 0)"],
      ...["color(rec2020 0.2 0.4 0.9)", "color(xyz 0.2 0.4 0.5)", "16px", "not a color", ""],
    ];
    // Another copy, so the two do not share their list of color spaces.
    const whole = createRequire(nativeUtils)("culori");
    const cut = await small();

    assert.ok(ofTokens.length > 10);
    for (const color of colors) {
      const [mine, theirs] = [cut.parse(color), whole.parse(color)];
      assert.deepEqual(mine, theirs, color);
      assert.equal(cut.formatHex(mine), whole.formatHex(theirs), color);
      assert.equal(cut.formatHex8(mine), whole.formatHex8(theirs), color);
      if (!mine) continue;
      for (const weight of [0, 0.3, 1]) {
        assert.equal(
          cut.formatHex(cut.interpolate(["#ffffff", color])(weight)),
          whole.formatHex(whole.interpolate(["#ffffff", color])(weight)),
          color,
        );
      }
    }
  });
});

// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off, "Room in the phone app".
describe("the API's docs stay out of the phone app", () => {
  const contract = join(root, "packages/shared/src/contract/sample.ts");
  const code = `
    const other = { when: "it is not there" };
    export const route = { id: "getOne", summary: "Read one", noBusinessCheck: "own row",
      errors: [{ status: 404, code: "not_found", when: \`\${other.when}, or gone\` }],
      query: z.object({ when: z.string().describe("The day").min(2), summary: z.string() }) };`;

  /** The words and names left in a file after the phone's Babel step. */
  function wordsIn(filename, src) {
    const { transformer } = fromMobile(join(mobile, "metro.config.js")).default;
    const babel = fromMobile(transformer.babelTransformerPath);
    const options = { projectRoot: mobile, platform: "ios", dev: false, type: "module" };
    assert.equal(babel.isDefaultConfig({ filename, options }), !filename.includes("contract"));
    const { ast } = babel.transform({ filename, src, options, plugins: [] });
    const found = [];
    JSON.stringify(ast.program, (_, node) => {
      if (node?.type === "StringLiteral") found.push(node.value);
      if (node?.type === "TemplateElement") found.push(node.value.raw);
      if (node?.type === "Identifier") found.push(node.name);
      return node;
    });
    return found;
  }

  it("Given a contract file, then its docs are gone, and its codes, schemas and checks stay", () => {
    const words = wordsIn(contract, code);

    for (const gone of ["Read one", "own row", "it is not there", ", or gone", "describe"]) {
      assert.ok(!words.includes(gone), gone);
    }
    for (const kept of ["getOne", "not_found", "min", "object"]) {
      assert.ok(words.includes(kept), kept);
    }
    assert.equal(words.filter((word) => word === "string").length, 2);
  });

  it("Given any other file, then its words stay", () => {
    const words = wordsIn(join(root, "packages/shared/src/sample.ts"), code);

    for (const kept of ["Read one", "it is not there", "describe", "The day"]) {
      assert.ok(words.includes(kept), kept);
    }
  });

  it("Given the shared package's door, then the phone gets nothing for openapi.yaml's writer, and no phone code calls it or reads the docs", () => {
    const door = join(root, "packages/shared/src/index.ts");
    const { resolver } = fromMobile(join(mobile, "metro.config.js")).default;
    const resolve = (from, name, platform) =>
      resolver.resolveRequest(
        { originModulePath: from, resolveRequest: () => "as before" },
        name,
        platform,
      );
    const readers = phoneCode()
      .filter((path) => !/\.test\.tsx?$/.test(path) && !path.endsWith("contract/openapi.ts"))
      .filter((path) =>
        /\bbuildOpenApi\(|\broute\.(summary|noBusinessCheck)\b|\berror\.when\b|\.description\b/.test(
          readFileSync(join(root, path), "utf8"),
        ),
      );

    // The name the door uses today, or the cut does nothing.
    assert.ok(readFileSync(door, "utf8").includes('from "./contract/openapi"'));
    for (const platform of ["ios", "android"]) {
      assert.deepEqual(resolve(door, "./contract/openapi", platform), { type: "empty" }, platform);
      assert.equal(resolve(door, "./contract/route", platform), "as before");
      // Another package's file of that name still comes, also when its name ends like ours.
      for (const other of ["maker", "other-shared"]) {
        const from = `/app/node_modules/${other}/src/index.ts`;
        assert.equal(resolve(from, "./contract/openapi", platform), "as before", other);
      }
    }
    assert.deepEqual(readers, []);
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

// B541: the mascot took the place of the picture of the app. Six poses now, still
// less than that one picture was (266 KB).
describe("the mascot's pictures", () => {
  it("Given the pictures the app holds, when they are read, then each is a WebP and all of them stay under 205 KB", () => {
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
    assert.ok(bytes < 205_000, `${bytes} bytes`);
  });

  it("Given the moving mascot, when its pictures are read, then they stay under 600 KB", () => {
    // 315 KB with frames of 360 px, blurred on an iPhone (B640).
    const door = join(mobile, "src/features/brand/MascotCheer.tsx");
    const bytes = [...readFileSync(door, "utf8").matchAll(/require\("([^"]+)"\)/g)]
      .map((m) => readFileSync(join(dirname(door), m[1])).length)
      .reduce((sum, size) => sum + size, 0);

    assert.ok(bytes > 0 && bytes < 600_000, `${bytes} bytes`);
  });
});
