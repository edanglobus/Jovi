// Spec: agent-os/specs/2027-01-02-0900-opening-the-app (B1051): the phone's own start screen.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { START_LOGO } from "../packages/ui/src/icons/logo-line.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

test("Given the phone's own start screen, then it is the first frame of the app's opening page: the same blue and logo size, with a light clock", () => {
  const { expo } = JSON.parse(readFileSync(`${root}apps/mobile/app.json`, "utf8"));
  const [, screen] = expo.plugins.find((one) => one[0] === "expo-splash-screen");
  const looks = readFileSync(`${root}packages/tokens/src/looks.ts`, "utf8");
  // No `dark`: the same blue in Light and Dark.
  assert.deepEqual(screen, {
    image: "./assets/splash-logo.png",
    imageWidth: START_LOGO,
    backgroundColor: looks.match(/"day": \{[^}]*"middle": "(#\w+)"/)?.[1],
  });
  assert.equal(expo.ios.infoPlist.UIStatusBarStyle, "UIStatusBarStyleLightContent");
});
