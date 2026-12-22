// The phone UI packages (B349, versions from its shape.md): exact, one copy each, not on the web.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const lockfile = readFileSync(join(root, "pnpm-lock.yaml"), "utf8");

const VERSIONS = {
  uniwind: "1.14.1",
  tailwindcss: "4.3.5",
  "react-native-reanimated": "4.7.1",
  "react-native-worklets": "0.13.3",
  "expo-haptics": "58.0.8",
  "@react-native/metro-config": "0.88.2",
};
const UI_OPTIONAL_PEERS = [
  "uniwind",
  "react-native-reanimated",
  "react-native-worklets",
  "expo-haptics",
  "expo",
];
const PHONE_ONLY = /^(react-native|@react-native|expo|@expo|uniwind)(?![a-z])/;

/** Every version of a package in the lockfile's `packages:` list. */
function lockedVersions(name) {
  const packages = lockfile.split(/^packages:$/m)[1].split(/^snapshots:$/m)[0];
  const keys = [...packages.matchAll(/^ {2}'?((?:@[^/\s]+\/)?[^@\s]+)@([^\s:'(]+)/gm)];
  return keys.filter((key) => key[1] === name).map((key) => key[2]);
}

describe("phone UI packages", () => {
  it("given apps/mobile/package.json and packages/ui/package.json, then the packages in shape.md have those exact versions, with no ^ or ~, and the same version in both", () => {
    const app = readJson("apps/mobile/package.json");
    const ui = readJson("packages/ui/package.json");
    const pick = (pkg) => {
      const all = { ...pkg.dependencies, ...pkg.devDependencies };
      return Object.fromEntries(Object.keys(VERSIONS).map((name) => [name, all[name]]));
    };

    assert.deepEqual(pick(app), VERSIONS, "apps/mobile");
    assert.deepEqual(pick(ui), VERSIONS, "packages/ui");
    for (const name of UI_OPTIONAL_PEERS) {
      assert.ok(ui.peerDependencies[name], `${name} is a peer of @jovi/ui`);
      assert.equal(ui.peerDependenciesMeta[name]?.optional, true, `${name} is optional`);
    }
  });

  it("given pnpm-lock.yaml, then Reanimated, Worklets and Uniwind each have one version", () => {
    const names = ["react-native-reanimated", "react-native-worklets", "uniwind"];

    const locked = Object.fromEntries(names.map((name) => [name, lockedVersions(name)]));

    assert.deepEqual(locked, Object.fromEntries(names.map((name) => [name, [VERSIONS[name]]])));
  });

  it("given Uniwind and Expo resolve metro from their own folders, then both get the same version", () => {
    const app = createRequire(join(root, "apps/mobile/package.json"));
    const from = (require, name) => createRequire(realpathSync(require.resolve(name)));
    const expoMetro = from(from(app, "expo/package.json"), "@expo/metro/package.json");
    const uniwind = from(app, "uniwind/package.json");

    assert.equal(uniwind("metro/package.json").version, expoMetro("metro/package.json").version);
  });

  it("given apps/web, then its install holds no React Native, Expo, Uniwind or Reanimated of its own", () => {
    const { dependencies, devDependencies } = readJson("apps/web/package.json");
    const folder = join(root, "apps/web/node_modules");
    const installed = readdirSync(folder).flatMap((name) =>
      name.startsWith("@") ? readdirSync(join(folder, name)).map((sub) => `${name}/${sub}`) : name,
    );
    const importer = lockfile.match(/^ {2}apps\/web:\n[\s\S]*?(?=^ {2}\S)/m)[0];

    const names = [...Object.keys({ ...dependencies, ...devDependencies }), ...installed];

    assert.ok(installed.includes("react"));
    assert.deepEqual(
      names.filter((name) => PHONE_ONLY.test(name)),
      [],
    );
    assert.doesNotMatch(importer, /react-native|expo|uniwind/);
  });
});
