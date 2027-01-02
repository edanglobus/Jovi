// Spec: agent-os/specs/2026-12-23-1555-bax-character (B540): the apps hold what the script draws.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { CHEER_SHEET } from "../apps/mobile/src/features/brand/mascot-cheer-order.ts";
import { MASCOT_START } from "../apps/mobile/src/features/brand/mascot-start.ts";
import { PICTURES, SENT } from "./brand-mascot.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

/** The code of the apps and packages, without tests and built folders. */
function codeUnder(dir) {
  return readdirSync(`${root}${dir}`, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      return /^(node_modules|dist|assets|coverage|\..*)$/.test(entry.name) ? [] : codeUnder(path);
    }
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

// Spec: agent-os/specs/2026-12-25-2050-iphone-screens (B640): 240 pt is 720 px on an iPhone.
test("Given the frames of the closed job, then each is at least 560 px", () => {
  const [side] = PICTURES.flatMap(({ moving }) => (moving ? [moving.closed.side] : []));
  assert.ok(side >= 560, `${side} px`);
});

test("Given the script's list, then each app has those mascot files and no other", () => {
  for (const { folder, poses, moving = {} } of PICTURES) {
    const drawn = readdirSync(`${root}${folder}`).filter((file) => file.startsWith("mascot-"));
    assert.deepEqual(
      drawn.sort(),
      Object.keys({ ...poses, ...moving })
        .map((pose) => `mascot-${pose}.webp`)
        .sort(),
      folder,
    );
  }
});

test("Given the script's list, then each pose has a picture in the source folder", () => {
  for (const { poses, moving = {} } of PICTURES) {
    for (const pose of Object.keys(poses)) {
      assert.ok(existsSync(`${root}design/v4/bax/poses/${pose}.webp`), pose);
    }
    for (const name of Object.keys(moving)) {
      assert.ok(existsSync(`${root}design/v4/bax/moving/${name}.webp`), name);
    }
  }
});

test("Given the frames the script leaves out, then the app plays the earlier one that looks the same in their place", () => {
  const { closed } = PICTURES.find(({ moving }) => moving).moving;
  const all = Array.from({ length: closed.columns * closed.rows }, (_, frame) => frame);
  const kept = all.filter((frame) => !(frame in closed.repeats));

  assert.equal(closed.columns, CHEER_SHEET.columns);
  assert.equal(closed.rows, CHEER_SHEET.rows);
  assert.deepEqual(
    [...CHEER_SHEET.jump, ...CHEER_SHEET.laugh],
    all.map((frame) => kept.indexOf(closed.repeats[frame] ?? frame)),
  );
});

test("Given all code, then his name is written only in MASCOT_NAME, and only features/brand names a picture of him", () => {
  const product = "packages/shared/src/constants/product.ts";
  const name = readFileSync(`${root}${product}`, "utf8").match(/MASCOT_NAME = "([^"]+)"/)?.[1];
  assert.ok(name);
  const code = ["api", "mobile", "web"]
    .map((app) => `apps/${app}/src`)
    .concat("packages/shared/src", "packages/ui/src")
    .flatMap(codeUnder)
    // A comment may point to the design folder and the spec, which keep his first name.
    .map((path) => ({
      path,
      text: readFileSync(`${root}${path}`, "utf8").replaceAll(/v4\/bax|bax-character/g, ""),
    }));

  assert.ok(code.length > 500);
  const saysName = code.filter(({ text }) => new RegExp(`\\b${name}\\b`, "i").test(text));
  assert.deepEqual(
    saysName.map(({ path }) => path),
    [product],
  );
  for (const { path, text } of code) {
    if (/mascot-[a-z-]+\.(webp|png)/.test(text)) assert.match(path, /\/features\/brand\//);
  }
});

test("Given the phone's own start screen, then the app's loading page after it has the same picture size and color, so nothing jumps", () => {
  const { expo } = JSON.parse(readFileSync(`${root}apps/mobile/app.json`, "utf8"));
  const [, screen] = expo.plugins.find((one) => one[0] === "expo-splash-screen");
  // The page of the Servlex look, which the app opens with (spec 2027-01-02-0900-opening-the-app).
  const looks = readFileSync(`${root}packages/tokens/src/looks.ts`, "utf8");
  assert.deepEqual(screen, {
    image: "./assets/splash-mascot.png",
    imageWidth: MASCOT_START.ios,
    android: { imageWidth: MASCOT_START.android },
    backgroundColor: looks.match(/"servlex": \{\s+"light": \{.*?"page": "(#\w+)"/s)?.[1],
  });
});

test("Given the pictures the API sends, then the web's public folder has them and no other", () => {
  assert.deepEqual(
    readdirSync(`${root}apps/web/public/mascot`).sort(),
    SENT.map(({ file }) => file.split("/").pop()).sort(),
  );
});
