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
const APP_NATIVE = [
  "@expo-google-fonts/inter",
  "@react-native-community/datetimepicker",
  "@react-native/metro-config",
  "@sentry/react-native", // B860: crashes of the app itself
  "expo",
  "expo-application",
  "expo-clipboard",
  "expo-constants",
  "expo-crypto",
  "expo-dev-client",
  "expo-device",
  "expo-file-system",
  "expo-font",
  "expo-haptics",
  "expo-image-manipulator",
  "expo-image-picker",
  "expo-linking",
  "expo-location",
  "expo-notifications",
  "expo-router",
  "expo-secure-store",
  "expo-sharing",
  // The start screen (2026-12-22-2350-logo-inside-the-apps); shows in the next app build.
  "expo-splash-screen",
  "expo-status-bar",
  "react-native",
  "react-native-reanimated",
  "react-native-safe-area-context",
  "react-native-screens",
  "react-native-svg",
  "react-native-worklets",
];
const UI_NATIVE = [
  "@react-native/metro-config",
  "expo",
  "expo-haptics",
  "react-native",
  "react-native-reanimated",
  "react-native-svg",
  "react-native-web",
  "react-native-worklets",
];
const APP_PLUGINS = [
  "expo-router",
  "expo-secure-store",
  "expo-font",
  "expo-image-picker",
  "@react-native-community/datetimepicker",
  "expo-location",
  "expo-notifications",
  "@sentry/react-native/expo", // B860
  "expo-splash-screen",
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

  // Spec: agent-os/specs/2026-12-22-2011-phone-primitives (B350 needs no new development build).
  it("given package.json of the app and of @jovi/ui, app.json and eas.json, then no native package is added", () => {
    const nativeOf = (path) => {
      const { dependencies, devDependencies, peerDependencies } = readJson(path);
      return Object.keys({ ...dependencies, ...devDependencies, ...peerDependencies })
        .filter((name) =>
          /^(expo|react-native|@react-native|@expo|@rn-primitives|@sentry)(?![a-z])/.test(name),
        )
        .sort();
    };
    const plugins = readJson("apps/mobile/app.json").expo.plugins.map((item) => [item].flat()[0]);

    // A new name here needs a new development build: add it on purpose.
    assert.deepEqual(nativeOf("apps/mobile/package.json"), APP_NATIVE);
    assert.deepEqual(nativeOf("packages/ui/package.json"), UI_NATIVE);
    assert.deepEqual(plugins, APP_PLUGINS);
    assert.doesNotMatch(JSON.stringify(readJson("apps/mobile/eas.json")), /plugin|native/i);
  });
});
