// Spec: agent-os/specs/2026-12-23-1555-bax-character (B540): the apps hold what the script draws.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { PICTURES } from "./brand-mascot.mjs";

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

test("Given the script's list, then each app has those mascot files and no other", () => {
  for (const { folder, poses } of PICTURES) {
    const drawn = readdirSync(`${root}${folder}`).filter((file) => file.startsWith("mascot-"));
    assert.deepEqual(
      drawn.sort(),
      Object.keys(poses)
        .map((pose) => `mascot-${pose}.webp`)
        .sort(),
      folder,
    );
  }
});

test("Given the script's list, then each pose has a picture in the source folder", () => {
  for (const { poses } of PICTURES) {
    for (const pose of Object.keys(poses)) {
      assert.ok(existsSync(`${root}design/v4/bax/poses/${pose}.webp`), pose);
    }
  }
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
