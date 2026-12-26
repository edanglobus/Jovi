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
import { createRequire, registerHooks } from "node:module";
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

/** True when the phone gets nothing for a file that the asker does have. */
const isLeftOut = (originModulePath, name) =>
  fromMobile(join(mobile, "metro.config.js")).default.resolver.resolveRequest(
    {
      originModulePath,
      resolveRequest: () => ({ type: "sourceFile", filePath: originModulePath }),
    },
    name,
    "ios",
  ).type === "empty";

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

// Spec: agent-os/specs/2026-12-26-0930-phone-app-size (B715).
describe("zod's JSON Schema writer on the phone (B715)", () => {
  const FILES = ["to-json-schema.js", "json-schema-processors.js", "json-schema-generator.js"];

  it("Given zod's files, when they ask for its JSON Schema writer, then the phone gets nothing, and zod still has it under these names", () => {
    const askers = [
      ["v4/core/index.js", FILES.map((file) => `./${file}`)],
      ["v4/classic/schemas.js", FILES.slice(0, 2).map((file) => `../core/${file}`)],
      ["v4/classic/external.js", ["../core/json-schema-processors.js"]],
    ];
    for (const [file, names] of askers) {
      const asker = join(zod, file);
      for (const name of names) {
        assert.ok(readFileSync(asker, "utf8").includes(`"${name}"`), `${file} asks for ${name}`);
        for (const platform of PLATFORMS) {
          assert.deepEqual(phoneResolve(asker, name, platform), { type: "empty" }, name);
        }
      }
    }
    const main = otherPackage("schemas");
    writeFileSync(join(dirname(main), "to-json-schema.js"), "");
    assert.equal(phoneResolve(main, "./to-json-schema.js", "ios").type, "sourceFile");
  });

  it("Given zod without the parts the phone leaves out, when schemas of each kind check values, then the answers and the messages are the same as with all of zod", () => {
    const nothing = join(folder, "nothing.cjs");
    writeFileSync(nothing, "");
    const load = () => {
      for (const path of Object.keys(fromMobile.cache)) {
        if (path.startsWith(zod)) delete fromMobile.cache[path];
      }
      return fromMobile("zod").z;
    };
    const answers = (z) => {
      const schema = z
        .object({
          name: z.string().trim().min(2).max(5),
          email: z.email().nullable().optional(),
          at: z.iso.datetime().default("2026-01-01T00:00:00Z"),
          cents: z.number().int().min(0).describe("money"),
          kind: z.enum(["a", "b"]).catch("a"),
          tags: z.array(z.union([z.string(), z.literal(1)])).max(2),
          page: z.coerce.number().optional(),
          more: z.record(z.string(), z.unknown()).transform((value) => Object.keys(value)),
        })
        .strict()
        .refine((value) => value.name !== "no", "Not this name");
      const good = {
        name: " Ann ",
        cents: 5,
        kind: "z",
        tags: ["x", 1],
        page: "2",
        more: { b: 1 },
      };
      const bad = {
        name: "A",
        email: "x",
        at: "now",
        cents: 1.5,
        tags: [1, 1, 2],
        more: 1,
        odd: 1,
      };
      return [good, bad, { ...good, name: "no" }, null].map((value) =>
        JSON.stringify(schema.safeParse(value)),
      );
    };

    const whole = answers(load());
    let left = 0;
    const hooks = registerHooks({
      resolve(name, context, next) {
        const asker = context.parentURL?.startsWith("file:")
          ? fileURLToPath(context.parentURL)
          : "";
        if (!asker.startsWith(zod) || !name.startsWith(".")) return next(name, context);
        // Node loads zod's .cjs files, Metro the .js ones next to them.
        const asked = name.replace(/\.cjs$/, ".js");
        if (!isLeftOut(asker, asked)) return next(name, context);
        left += 1;
        return { url: pathToFileURL(nothing).href, shortCircuit: true };
      },
    });
    let cut;
    try {
      cut = answers(load());
    } finally {
      hooks.deregister();
    }

    assert.ok(left >= 5, `${left} imports left out`);
    assert.deepEqual(cut, whole);
    assert.match(whole[1], /Invalid email/);
  });

  it("Given the code of the phone app, `@jovi/ui` and `@jovi/shared`, when it is scanned, then only openapi.yaml's writer uses it, and nothing reads a schema's own limits", () => {
    const uses =
      /\b(toJSONSchema|JSONSchemaGenerator)\b|["']~standard["']|\.(minLength|maxLength|minValue|maxValue|isInt|minDate|maxDate)\b|(?<!\.)\.format\b(?!\s*\()/;

    const found = phoneCode()
      .filter((path) => !/\.test\.tsx?$/.test(path) && !path.startsWith("packages/ui/src/web/"))
      .filter((path) => uses.test(readFileSync(join(root, path), "utf8")));

    assert.deepEqual(found, ["packages/shared/src/contract/openapi.ts"]);
    for (const code of [
      "z.toJSONSchema(job)",
      'job["~standard"]',
      "name.maxLength",
      "name.format",
    ]) {
      assert.ok(uses.test(code), code);
    }
    assert.ok(!uses.test("dates.format(day)"));
  });
});

describe("the parts of react-native-svg the phone never draws (B715)", () => {
  const svg = dirname(realpathSync(fromMobile.resolve("react-native-svg/package.json")));
  const lucide = createRequire(join(root, "packages/ui/package.json")).resolve(
    "lucide-react-native",
  );

  it("Given its own files, when they ask for a filter, then the phone gets nothing, and the plain parts and the reader of SVG texts still come (B782)", () => {
    const names = (file) =>
      [...readFileSync(join(svg, file), "utf8").matchAll(/from '(\.\/[^']+)'/g)].map(([, n]) => n);
    const door = names("src/ReactNativeSVG.ts");
    const parts = names("src/elements.ts");

    assert.ok(door.includes("./xml"));
    assert.ok(!isLeftOut(join(svg, "src/ReactNativeSVG.ts"), "./xml"));
    const out = parts.filter((name) => isLeftOut(join(svg, "src/elements.ts"), name));
    assert.deepEqual(
      out,
      parts.filter((name) => name.startsWith("./elements/filters/")),
    );
    assert.ok(out.length > 20);
    assert.ok(parts.includes("./elements/Path") && !out.includes("./elements/Path"));
    assert.ok(!isLeftOut("/app/node_modules/maker/main.js", "./elements/filters/FeBlend"));
  });

  it("Given the phone's code and every Lucide icon, when they are read, then none uses a part that is left out", () => {
    const uses = /import[^;]*\b(Fe[A-Z]\w*|Filter)\b[^;]*from "react-native-svg/;
    const found = phoneCode().filter((path) => uses.test(readFileSync(join(root, path), "utf8")));
    const icons = join(lucide.slice(0, lucide.lastIndexOf("/dist/")), "dist/esm/icons");
    const tags = new Set(
      readdirSync(icons)
        .filter((file) => file.endsWith(".mjs"))
        .flatMap((file) =>
          [...readFileSync(join(icons, file), "utf8").matchAll(/\[\s*"(\w+)",\s*\{/g)].map(
            ([, tag]) => tag,
          ),
        ),
    );

    assert.deepEqual(found, []);
    assert.ok(uses.test('import Svg, { Filter } from "react-native-svg";'));
    assert.ok(tags.has("path"));
    assert.deepEqual(
      [...tags].filter((tag) => /^(fe[A-Z]|filter)/.test(tag)),
      [],
    );
  });
});

describe("our doors on the phone (B715)", () => {
  const { transformer } = fromMobile(join(mobile, "metro.config.js")).default;
  const babel = fromMobile(transformer.babelTransformerPath);
  const expo = createRequire(realpathSync(fromMobile.resolve("expo/package.json")));
  const generate = createRequire(expo.resolve("@expo/metro-config/babel-transformer"))(
    "@babel/generator",
  ).default;

  /** A door's code after the phone's Babel step. Metro names the app's own files from `apps/mobile`. */
  function built(path, src = readFileSync(join(root, path), "utf8")) {
    const filename = path.startsWith("apps/mobile/")
      ? path.slice("apps/mobile/".length)
      : join(root, path);
    const options = { projectRoot: mobile, platform: "ios", dev: false, type: "module" };
    const { ast } = babel.transform({ filename, src, options, plugins: [] });
    return { filename, options, code: generate(ast).code };
  }
  /** Each name's own getter, as Expo writes them, against the one in the loop. */
  const isBuiltSmall = (code) => /files\[at\]\[name\]/.test(code);

  /** Every value a door passes on, with its file: `[name, file]`. */
  const passedOn = (src) =>
    [...src.replace(/\/\/.*$/gm, "").matchAll(/export \{([^}]*)\} from "([^"]+)"/g)].flatMap(
      ([, names, file]) =>
        names
          .split(",")
          .map((name) => name.trim())
          .filter((name) => name && !name.startsWith("type "))
          .map((name) => [name, file]),
    );
  const run = (code, load, exports = {}) => {
    new Function("exports", "require", code)(exports, load);
    return exports;
  };

  it("Given every door of the app, `@jovi/shared` and `@jovi/ui` that only passes on names, when it is built, then it has one loop and no getter per name, and gives each name from its own file", () => {
    const doors = phoneCode()
      .filter((path) => /(^|[\\/])index\.ts$/.test(path) && !path.includes("src/web/"))
      .map((path) => ({ path, src: readFileSync(join(root, path), "utf8") }))
      .filter(
        ({ src }) =>
          !src
            .replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, "")
            .replace(/export (type )?\{[^}]*\} from "[^"]+";/g, "")
            .trim(),
      );

    assert.ok(doors.some(({ path }) => path === "packages/shared/src/index.ts"));
    assert.ok(doors.length > 25);
    for (const { path, src } of doors) {
      const { filename, options, code } = built(path);
      assert.equal(babel.isDefaultConfig({ filename, options }), false, path);
      assert.ok(isBuiltSmall(code), path);
      assert.ok((code.match(/\bget(: |\()/g) ?? []).length === 1, path);

      const from = passedOn(src);
      const door = run(code, (file) => new Proxy({}, { get: (_, name) => `${name} of ${file}` }));

      assert.deepEqual(Object.keys(door).sort(), from.map(([name]) => name).sort(), path);
      for (const [name, file] of from) assert.equal(door[name], `${name} of ${file}`);
      assert.equal(door.__esModule, true);
    }
  });

  it("Given files that load each other in a circle, when a door loads them, then they load in the door's order, a later file already reads an earlier one through the door, and a value that changes is read new", () => {
    const { code } = built(
      "packages/shared/src/index.ts",
      'export { a, type A } from "./a";\nexport type { T } from "./types";\nexport { b } from "./b";',
    );
    const door = {};
    const first = { a: 1 };
    const seen = [];
    run(
      code,
      (file) => {
        seen.push([file, Object.keys(door).join(), file === "./b" ? door.a : undefined]);
        return file === "./a" ? first : { b: 2 };
      },
      door,
    );
    first.a = 3;

    assert.deepEqual(seen, [
      ["./a", "a,b", undefined],
      ["./b", "a,b", 1],
    ]);
    assert.deepEqual([door.a, door.b], [3, 2]);
  });

  it("Given a door with code of its own, a name it changes, a star, or a file that is no door, when it is built, then it stays as it was", () => {
    const pass = 'export { a } from "./a";\n';
    const kept = [
      ["packages/shared/src/index.ts", `${pass}export const b = 1;`],
      ["packages/shared/src/index.ts", `${pass}export { c as d } from "./c";`],
      ["packages/shared/src/index.ts", `${pass}export { default } from "./c";`],
      ["packages/shared/src/index.ts", `${pass}export * from "./c";`],
      ["packages/shared/src/index.ts", `import "./c";\n${pass}`],
      ["packages/shared/src/names.ts", pass],
      ["packages/other/src/index.ts", pass],
    ];
    for (const [path, src] of kept) {
      const { code } = built(path, src);
      assert.ok(!isBuiltSmall(code), src);
      assert.match(code, /exports, "a"/, src);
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

// B541: the mascot took the place of the picture of the app. Eight poses now (B676: thumbs up, 10 KB;
// B782: the one in the workshop, 13 KB, and a larger one for his close-up, 8 KB), still less than that one
// picture was (266 KB).
describe("the mascot's pictures", () => {
  it("Given the pictures the app holds, when they are read, then each is a WebP and all of them stay under 232 KB", () => {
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
    assert.ok(bytes < 232_000, `${bytes} bytes`);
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
