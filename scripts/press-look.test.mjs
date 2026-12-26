// Spec: agent-os/specs/2026-12-26-2000-app-speed-part-2, "A press can be seen".
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";

const files = globSync("{apps/mobile,packages/ui}/src/**/*.tsx").filter(
  (file) => !/\/web\/|\.test\.|\.stories\./.test(file),
);
/** Each `<Pressable>` of a file: its props and whether something is drawn in it. */
const pressables = (code) =>
  [...code.matchAll(/<Pressable\b((?:=>|[^>])*?)(\/?)>\s*(\{\(\{ pressed \}\))?/g)].map(
    ([, props, end, child]) => ({
      props,
      child: child ?? "",
      isEmpty: end === "/",
    }),
  );

test("Given the phone's code, when a Pressable draws something, then it changes while pressed; else use PressArea of @jovi/ui", () => {
  const still = files.filter((file) =>
    pressables(readFileSync(file, "utf8")).some(
      ({ props, child, isEmpty }) =>
        !isEmpty && !/pressed|onPressIn|\.\.\.(press|props)/i.test(props + child),
    ),
  );

  assert.ok(files.length > 100);
  assert.deepEqual(still, []);
});
