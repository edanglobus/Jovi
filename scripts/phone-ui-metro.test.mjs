// The phone app's Metro (B349): what a class becomes on iOS and Android, and which components a
// file gets for `react-native`. Loads the real apps/mobile/metro.config.js and runs its transformer.
import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = fileURLToPath(new URL("..", import.meta.url));
const mobile = join(root, "apps/mobile");
const uiSrc = join(root, "packages/ui/src");
const phoneStyles = join(uiSrc, "styles.css");
const fromMobile = createRequire(join(mobile, "package.json"));

// Uniwind reads `cssEntryFile` from the folder Metro runs in.
process.chdir(mobile);

// Outside the repo: Uniwind also scans the folder of the stylesheet it is given.
const probeFolder = realpathSync(mkdtempSync(join(tmpdir(), "jovi-phone-ui-")));
after(() => rmSync(probeFolder, { recursive: true, force: true }));

function metroConfig() {
  const path = join(mobile, "metro.config.js");
  assert.ok(existsSync(path), "apps/mobile/metro.config.js is missing");
  const loaded = fromMobile(path);
  return loaded.default ?? loaded;
}

/** The phone stylesheet plus one file that uses the classes, as native styles for `platform`. */
async function nativeStyles(platform, classes) {
  const config = metroConfig();
  const { uniwind } = config.transformer;
  assert.equal(join(mobile, uniwind.cssEntryFile), phoneStyles, "cssEntryFile is the phone door's");
  const entry = join(probeFolder, "entry.css");
  const source = `@import ${JSON.stringify(phoneStyles)};\n`;
  writeFileSync(entry, source);
  writeFileSync(
    join(probeFolder, "Box.tsx"),
    `export const Box = () => <View className="${classes.join(" ")}" />;\n`,
  );

  const { transform } = fromMobile(config.transformerPath);
  const result = await transform(
    { ...config.transformer, uniwind: { ...uniwind, cssEntryFile: relative(mobile, entry) } },
    mobile,
    relative(mobile, entry),
    Buffer.from(source),
    {
      type: "module",
      platform,
      dev: false,
      hot: false,
      minify: false,
      inlinePlatform: true,
      inlineRequires: false,
      unstable_transformProfile: "hermes-stable",
      customTransformOptions: {},
    },
  );
  return readStyles(result.output[0].data.code, platform);
}

/** Runs the written module the way the app does, with a stand-in for `Uniwind` that keeps the styles. */
function readStyles(code, platform) {
  let made;
  const uniwind = {
    Uniwind: {
      __reinit: (generate) => {
        made = generate({ colorScheme: "light", currentThemeName: "light", fontScale: 1 });
      },
    },
  };
  const load = () => uniwind;
  vm.runInNewContext(code, {
    __d: (factory) => factory(globalThis, load, load, load, { exports: {} }, {}, [0, 1, 2, 3]),
  });
  assert.ok(made, `the ${platform} stylesheet calls Uniwind.__reinit`);

  const vars = Object.assign(
    Object.create(null),
    made.vars,
    made.scopedVars["__uniwind-platform-native"],
    made.scopedVars[`__uniwind-platform-${platform}`],
  );
  return {
    variable: (name) => vars[name]?.(vars),
    // As Uniwind's store does: a class can set variables ("--...") its other styles read.
    style: (className) => {
      const rules = made.stylesheet[className];
      assert.ok(rules, `${className} makes a native style on ${platform}`);
      const entries = rules.flatMap((rule) => rule.entries);
      const own = Object.create(vars);
      for (const [name, value] of entries) if (name.startsWith("--")) own[name] = value;
      return Object.fromEntries(
        entries
          .filter(([name]) => !name.startsWith("--"))
          .map(([name, value]) => [name, value(own)]),
      );
    },
  };
}

/** One value for all sides or corners, whichever way it is written. */
function same(style, pattern) {
  const values = Object.entries(style).filter(([name]) => pattern.test(name));
  assert.ok(values.length > 0, `${pattern} in ${JSON.stringify(style)}`);
  assert.equal(new Set(values.map(([, value]) => value)).size, 1, JSON.stringify(style));
  return values[0][1];
}

// Node cannot import the .ts file here, and it is one plain object, so read it as text.
function v4Tokens() {
  const code = readFileSync(join(root, "packages/tokens/src/tokens.ts"), "utf8");
  const body = code.slice(code.indexOf("{"), code.lastIndexOf("}") + 1);
  return vm.runInNewContext(`(${body})`);
}

const PLATFORMS = ["ios", "android"];

describe("phone styles from Metro", () => {
  it("given apps/mobile/metro.config.js and the phone styles.css turned into native styles by its transformer for iOS and for Android with a class-styled file in the scan, then --color-text-primary is #0e1b2b, --color-bg-surface is #ffffff, rounded-card is 12 and p-4 is 16, the same values as tokens", async () => {
    const tokens = v4Tokens();
    const classes = ["text-text-primary", "bg-bg-surface", "rounded-card", "p-4"];

    for (const platform of PLATFORMS) {
      const { variable, style } = await nativeStyles(platform, classes);

      const ink = variable("--color-text-primary").toLowerCase();
      const surface = variable("--color-bg-surface").toLowerCase();
      assert.equal(ink, "#0e1b2b", platform);
      assert.equal(ink, tokens.color.semantic.text.primary.toLowerCase());
      assert.equal(surface, "#ffffff", platform);
      assert.equal(surface, tokens.color.semantic.bg.surface.toLowerCase());
      assert.equal(style("text-text-primary").color.toLowerCase(), ink, platform);
      assert.equal(style("bg-bg-surface").backgroundColor.toLowerCase(), surface, platform);
      assert.equal(same(style("rounded-card"), /Radius$/), 12, platform);
      assert.equal(tokens.radius.card, 12);
      assert.equal(same(style("p-4"), /^padding/), 16, platform);
      assert.equal(tokens.space[4], 16);
    }
  });

  it("given the same output, then text-large-title is 34 with line height 41, weight 700 and letter spacing -0.68, as tokens.text.largeTitle", async () => {
    const { largeTitle } = v4Tokens().text;

    for (const platform of PLATFORMS) {
      const { style } = await nativeStyles(platform, ["text-large-title"]);

      const text = style("text-large-title");
      assert.equal(text.fontSize, 34, platform);
      assert.equal(text.lineHeight, 41, platform);
      assert.equal(String(text.fontWeight), "700", platform);
      assert.ok(Math.abs(text.letterSpacing - -0.68) < 0.001, `${platform}: ${text.letterSpacing}`);
    }
    assert.deepEqual(
      [largeTitle.fontSize, largeTitle.lineHeight, largeTitle.fontWeight, largeTitle.letterSpacing],
      [34, 41, "700", -0.68],
    );
  });
});

/** The first component file of the phone door or first screen file of the app. */
function firstScreenFile(folder) {
  const name = readdirSync(folder, { recursive: true })
    .sort()
    .find((path) => path.endsWith(".tsx") && !/\.(test|stories)\./.test(path));
  return join(folder, name);
}

describe("phone Metro resolver", () => {
  it("given Metro's resolver from metro.config.js, when a file in packages/ui/src or apps/mobile/src imports react-native, then it gets Uniwind's components", () => {
    const { resolver } = metroConfig();
    const nodeResolve = (context, name) => ({
      type: "sourceFile",
      filePath: realpathSync(createRequire(context.originModulePath).resolve(name)),
    });

    for (const folder of [join(uiSrc, "components"), join(mobile, "src/features")]) {
      const originModulePath = firstScreenFile(folder);
      for (const platform of PLATFORMS) {
        const { filePath } = resolver.resolveRequest(
          { originModulePath, resolveRequest: nodeResolve },
          "react-native",
          platform,
        );

        const uniwind = dirname(realpathSync(fromMobile.resolve("uniwind/package.json")));
        assert.match(relative(uniwind, filePath), /^(?!\.\.).*\bcomponents\b/, originModulePath);
      }
    }
  });
});

describe("phone root layout", () => {
  it("given apps/mobile/src/app/_layout.tsx, then its first import is @jovi/ui/styles.css", () => {
    const code = readFileSync(join(mobile, "src/app/_layout.tsx"), "utf8");

    const first = code.match(/^import\s[^;]*;/m)?.[0];

    assert.equal(first, 'import "@jovi/ui/styles.css";');
  });
});
