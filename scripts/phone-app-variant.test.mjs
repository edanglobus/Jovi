// Spec: agent-os/specs/2026-12-25-1900-servlex-dev-app (B630). Asks Expo for the config a build gets.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const mobile = fileURLToPath(new URL("../apps/mobile/", import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(`${mobile}${path}`, "utf8"));
const base = readJson("app.json").expo;
const { build } = readJson("eas.json");

function askExpo(variant) {
  const { APP_VARIANT: _, ...env } = process.env;
  if (variant !== undefined) env.APP_VARIANT = variant;
  return spawnSync(process.execPath, ["node_modules/expo/bin/cli", "config", "--json"], {
    cwd: mobile,
    env,
    encoding: "utf8",
  });
}
function configOf(variant) {
  const { status, stdout, stderr } = askExpo(variant);
  assert.equal(status, 0, stderr);
  return JSON.parse(stdout);
}
const icons = ({ icon, android }) => {
  const { foregroundImage, backgroundImage, monochromeImage } = android.adaptiveIcon;
  return { icon, foregroundImage, backgroundImage, monochromeImage };
};
/** Everything that must not differ between the two apps. */
const common = ({ name: _name, icon: _icon, ios, android, ...rest }) => {
  const { bundleIdentifier: _id, ...iosRest } = ios;
  const { package: _package, adaptiveIcon: _adaptiveIcon, ...androidRest } = android;
  return { ...rest, ios: iosRest, android: androidRest };
};

describe("the phone app's two variants", () => {
  const dev = configOf("dev");
  const store = configOf("store");

  it('Given `APP_VARIANT` is `dev`, when Expo reads the app config, then the name is "Servlex Dev", both ids are `app.jovi.mobile.dev` and every icon is a dev icon that exists, but for the one-color Android icon both share', () => {
    assert.equal(dev.name, `${base.name} Dev`);
    assert.equal(dev.ios.bundleIdentifier, "app.jovi.mobile.dev");
    assert.equal(dev.android.package, "app.jovi.mobile.dev");
    const { monochromeImage, ...drawn } = icons(dev);
    for (const path of Object.values(drawn)) {
      assert.match(path, /-dev\.png$/);
      assert.ok(existsSync(`${mobile}${path}`), path);
    }
    // Android colors this one itself, so both apps share it.
    assert.equal(monochromeImage, base.android.adaptiveIcon.monochromeImage);
  });

  it("Given `APP_VARIANT` is not set, when Expo reads the app config, then it is the dev app", () => {
    assert.deepEqual(configOf(undefined), dev);
  });

  it("Given `APP_VARIANT` is `store`, when Expo reads the app config, then name, ids and icons are those of `app.json`", () => {
    assert.equal(store.name, base.name);
    assert.equal(store.ios.bundleIdentifier, base.ios.bundleIdentifier);
    assert.equal(store.android.package, base.android.package);
    assert.deepEqual(icons(store), icons(base));
  });

  it("Given `APP_VARIANT` is another word, when Expo reads the app config, then it fails and names the variable", () => {
    const { status, stderr } = askExpo("prod");

    assert.notEqual(status, 0);
    assert.match(stderr, /APP_VARIANT must be one of: dev, store/);
  });

  it("Given either variant, then everything but name, ids and icons is the same", () => {
    assert.deepEqual(common(dev), common(store));
    assert.equal(dev.scheme, "jovi");
  });

  it("Given `eas.json`, then only `production` is the `store` variant, and `testflight` is a store-signed dev app with the `preview` values and its own build numbers", () => {
    const variantOf = (name) => {
      const profile = build[name];
      return profile.env?.APP_VARIANT ?? (profile.extends && variantOf(profile.extends));
    };
    const stores = Object.keys(build).filter((name) => variantOf(name) === "store");

    assert.deepEqual(stores, ["production"]);
    assert.equal(variantOf("testflight"), "dev");
    assert.equal(build.testflight.distribution, "store");
    assert.equal(build.testflight.environment, "preview");
    assert.equal(build.testflight.autoIncrement, true);
  });

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B906)
  it("Given a `testflight` build, then each person picks the new look on their own phone, and a store build stays on today's", () => {
    assert.equal(build.testflight.env.EXPO_PUBLIC_NEW_LOOK, "choice");
    assert.equal(build.production.env.EXPO_PUBLIC_NEW_LOOK, undefined);
  });

  it("Given the app config, then it says that only exempt encryption is used", () => {
    assert.equal(dev.ios.config.usesNonExemptEncryption, false);
    assert.equal(store.ios.config.usesNonExemptEncryption, false);
  });
});

describe("what a phone build is made from", () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const rules = (path) =>
    read(path)
      .split("\n")
      .filter((line) => line && !line.startsWith("#"));

  it("Given `.easignore`, which Expo reads instead of `.gitignore`, then it has every rule of `.gitignore`, so no secret or local file is uploaded", () => {
    const kept = rules(".easignore");

    assert.deepEqual(
      rules(".gitignore").filter((rule) => !kept.includes(rule)),
      [],
    );
  });

  it("Given a `testflight` build from GitHub, then it knows the app in App Store Connect and is sent there, for iPhone only", () => {
    const { submit } = readJson("eas.json");
    const workflow = read(".github/workflows/eas-build.yml");

    assert.match(submit.testflight.ios.ascAppId, /^\d+$/);
    assert.match(workflow, /options: \[.*testflight.*\]/);
    assert.match(workflow, /"\$PLATFORM" != ios[\s\S]+submit=\(--auto-submit\)/);
  });
});
