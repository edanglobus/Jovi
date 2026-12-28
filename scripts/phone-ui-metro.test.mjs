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

// Node cannot import the .ts file here, and it holds only plain objects, so read it as text. Its
// styles name `phoneFont`, which it imports from phone-font.ts.
function v4Tokens() {
  const code = readFileSync(join(root, "packages/tokens/src/tokens.ts"), "utf8");
  const groups = code.slice(code.indexOf("export const")).replaceAll("export const", "const");
  return vm.runInNewContext(`${groups.replaceAll(" as const", "")}; tokens`, {
    phoneFont: "Inter",
  });
}

/** The one family phone-font.ts, or phone-font.ios.ts on an iPhone, gives the style objects. */
function phoneFont(platform) {
  const name = platform === "ios" ? "phone-font.ios.ts" : "phone-font.ts";
  const path = join(root, "packages/tokens/src", name);
  assert.ok(existsSync(path), `packages/tokens/src/${name} is missing`);
  return readFileSync(path, "utf8").match(/export const phoneFont = "([^"]+)"/)?.[1];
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

  // Spec: agent-os/specs/2026-12-24-0142-system-font (B365).
  it("given the phone styles.css turned into native styles, then font-sans is the one family system-ui on iOS and Inter on Android, the same names as phone-font.ios.ts and phone-font.ts", async () => {
    const families = {};
    for (const platform of PLATFORMS) {
      const { style } = await nativeStyles(platform, ["font-sans"]);
      families[platform] = style("font-sans").fontFamily;
    }

    assert.deepEqual(families, { ios: "system-ui", android: "Inter" });
    assert.deepEqual(families, { ios: phoneFont("ios"), android: phoneFont("android") });
  });

  it("given the same output, then text-title has weight 600 and font-[500] weight 500 on both, with no family of their own, so weights come from fontWeight", async () => {
    for (const platform of PLATFORMS) {
      const { style } = await nativeStyles(platform, ["text-title", "font-[500]"]);

      const title = style("text-title");
      const medium = style("font-[500]");
      assert.equal(String(title.fontWeight), "600", platform);
      assert.equal(String(medium.fontWeight), "500", platform);
      assert.equal("fontFamily" in title, false, platform);
      assert.equal("fontFamily" in medium, false, platform);
    }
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

// Spec: agent-os/specs/2026-12-22-2011-phone-primitives (B350): the classes of the building blocks,
// read from their source. A class with no rule is ignored without a word, so each one is compiled.
const ts = createRequire(join(root, "package.json"))("typescript");
const BLOCKS = [
  "Button",
  "Badge",
  "Input",
  "Checkbox",
  "Avatar",
  "Segmented",
  "Card",
  "GroupCard",
  "ListRow",
  // Spec: agent-os/specs/2026-12-22-2301-get-started-card (B330).
  "ProgressBar",
  "StepRow",
  // Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4 (B351).
  "TabBar",
  "TabPage",
];
const parsed = new Map();

function parse(path) {
  if (!parsed.has(path)) {
    const code = readFileSync(path, "utf8");
    parsed.set(
      path,
      ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX),
    );
  }
  return parsed.get(path);
}

function blockFile(name) {
  const path = join(uiSrc, "components", `${name}.tsx`);
  assert.ok(existsSync(path), `packages/ui/src/components/${name}.tsx is missing`);
  return parse(path);
}

function visit(node, look) {
  look(node);
  ts.forEachChild(node, (child) => visit(child, look));
}

/** The same name in the file it is imported from (only this package's own files). */
function importedMeaning(specifier, file) {
  const from = specifier.parent.parent.parent.moduleSpecifier.text;
  const path = join(dirname(file.fileName), from);
  const target = from.startsWith(".") && [`${path}.ts`, `${path}.tsx`].find(existsSync);
  return target
    ? meaning((specifier.propertyName ?? specifier.name).text, parse(target))
    : undefined;
}

/** What a name stands for: a const or function of this file, or of the file it is imported from. */
function meaning(name, file) {
  let found;
  visit(file, (node) => {
    if (found || node.name?.text !== name) return;
    if (ts.isVariableDeclaration(node)) found = { node: node.initializer, file };
    if (ts.isFunctionDeclaration(node)) found = { node: node.body, file };
    if (ts.isImportSpecifier(node)) found = importedMeaning(node, file);
  });
  return found;
}

const COMPARES = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
]);

/** Every class an expression can give: its strings, and those of the names it uses. */
function classesIn(node, file, seen = new Set()) {
  if (!node || seen.has(node)) return [];
  seen.add(node);
  const all = (nodes) => nodes.flatMap((next) => classesIn(next, file, seen));
  if (ts.isTypeNode(node)) return [];
  if (
    ts.isStringLiteralLike(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddleOrTemplateTail(node)
  )
    return node.text.split(/\s+/).filter(Boolean);
  if (ts.isBinaryExpression(node) && COMPARES.has(node.operatorToken.kind)) return [];
  if (ts.isElementAccessExpression(node)) return all([node.expression]);
  if (ts.isPropertyAccessExpression(node)) return all([node.expression]);
  if (ts.isPropertyAssignment(node)) return all([node.initializer]);
  if (ts.isConditionalExpression(node)) return all([node.condition, node.whenTrue, node.whenFalse]);
  if (ts.isIdentifier(node)) {
    const known = meaning(node.text, file);
    return known ? classesIn(known.node, known.file, seen) : [];
  }
  const children = [];
  ts.forEachChild(node, (child) => {
    children.push(child);
  });
  return all(children);
}

/** The classes in every `className` (and `...ClassName`) of a file. */
function classesOf(file) {
  const classes = new Set();
  visit(file, (node) => {
    if (!ts.isJsxAttribute(node) || !/className$/i.test(node.name.getText())) return;
    for (const name of classesIn(node.initializer, file)) classes.add(name);
  });
  return [...classes];
}

describe("phone building blocks", () => {
  it("given every class the new components use, when Uniwind's Metro transformer runs for iOS and for Android, then each makes a native style, and no value holds uncompiled text (vars[, color-mix)", async () => {
    const byBlock = BLOCKS.map((name) => [name, classesOf(blockFile(name))]);
    for (const [name, classes] of byBlock) assert.ok(classes.length > 0, `${name} has no classes`);
    const classes = [...new Set(byBlock.flatMap(([, list]) => list))];

    for (const platform of PLATFORMS) {
      const { style } = await nativeStyles(platform, classes);

      for (const name of classes) {
        const values = JSON.stringify(style(name));
        assert.notEqual(values, "{}", `${name} makes an empty style on ${platform}`);
        assert.doesNotMatch(values, /vars\[|color-mix/, `${name} on ${platform}`);
      }
    }
  });

  it("given the new components, then no Animated.View has a className", () => {
    const animated = [];
    for (const name of BLOCKS) {
      visit(blockFile(name), (node) => {
        const opens = ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node);
        if (opens && /^Animated\./.test(node.tagName.getText())) animated.push([name, node]);
      });
    }

    const styled = animated.filter(([, node]) =>
      node.attributes.properties.some((prop) => /className$/i.test(prop.name?.getText() ?? "")),
    );

    assert.ok(animated.length > 0, "the Button's press is an Animated.View");
    assert.deepEqual(
      styled.map(([name]) => name),
      [],
    );
  });

  it("given a control with text, then its height is a minimum (min-h-*), never fixed", () => {
    for (const name of ["Button", "Input", "Checkbox", "Segmented", "ListRow"]) {
      const file = blockFile(name);
      const classes = classesOf(file);
      const fixed = classes.filter((item) => /^(?:max-)?h-(?!full$|auto$)/.test(item));
      visit(file, (node) => {
        if (ts.isPropertyAssignment(node) && /^(?:maxH|h)eight$/.test(node.name.getText()))
          fixed.push(node.getText());
      });

      assert.ok(
        classes.some((item) => item.startsWith("min-h-")),
        `${name} has a min-h-* class`,
      );
      assert.deepEqual(fixed, [], name);
    }
  });
});
