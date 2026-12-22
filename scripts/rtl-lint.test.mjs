// The RTL rule (scripts/lint/rtl-start-end.grit): app and UI styles use start/end, never
// left/right, so a Hebrew layout can flip (standards/global/constants-and-text.md).
import assert from "node:assert/strict";
import { test } from "node:test";
import { lintInCopy } from "./lint/lint-in-copy.mjs";

const MESSAGE = "use start and end";

function lint(folder, code) {
  const { status, out } = lintInCopy(folder, "styles.ts", code);
  return { failed: status !== 0, out };
}

const leftRight = `export const s = {
  a: { marginLeft: 4 },
  b: { paddingRight: 4 },
  c: { borderLeftWidth: 1 },
  d: { left: 0 },
  e: { right: 0 },
  f: { textAlign: "left" },
};
`;

test("given left/right styles in apps/mobile or packages/ui, when lint runs, then it fails and says use start and end", () => {
  for (const path of ["apps/mobile/src", "packages/ui/src"]) {
    const { failed, out } = lint(path, leftRight);
    assert.ok(failed, `${path}: lint should fail`);
    assert.equal(out.split(MESSAGE).length - 1, 6, `${path}: ${out}`);
  }
});

const leftRightCorners = `export const s = {
  a: { borderTopLeftRadius: 4 },
  b: { borderTopRightRadius: 4 },
  c: { borderBottomLeftRadius: 4 },
  d: { borderBottomRightRadius: 4 },
};
`;

test("given left/right corner radius keys in apps/mobile or packages/ui, when lint runs, then each is flagged", () => {
  for (const path of ["apps/mobile/src", "packages/ui/src"]) {
    const { failed, out } = lint(path, leftRightCorners);
    assert.ok(failed, `${path}: lint should fail`);
    assert.equal(out.split(MESSAGE).length - 1, 4, `${path}: ${out}`);
  }
});

test("given start/end styles, when lint runs, then it passes", () => {
  const code = `export const s = {
  a: { marginStart: 4, paddingEnd: 2, textAlign: "auto", start: 0 },
  b: { borderTopStartRadius: 4, borderTopEndRadius: 4, borderBottomStartRadius: 4 },
  c: { borderBottomEndRadius: 4, borderTopWidth: 1, borderRadius: 8 },
};
`;
  const { failed, out } = lint("apps/mobile/src", code);
  assert.ok(!failed && !out.includes(MESSAGE), out);
});

test("given left/right styles in apps/api, when lint runs, then they are not flagged", () => {
  assert.ok(!lint("apps/api/src", leftRight).out.includes(MESSAGE));
  assert.ok(!lint("apps/api/src", leftRightCorners).out.includes(MESSAGE));
});

test("given marginLeft or textAlign left in an apps/web style object, when lint runs, then it fails and says use start and end; start/end styles pass", () => {
  const bad = `export const s = {
  a: { marginLeft: 4 },
  f: { textAlign: "left" },
};
`;
  const good = `export const s = {
  a: { marginInlineStart: 4, paddingInlineEnd: 2, textAlign: "start" },
};
`;

  const failing = lint("apps/web/src", bad);
  const passing = lint("apps/web/src", good);

  assert.ok(failing.failed, `apps/web/src: lint should fail\n${failing.out}`);
  assert.equal(failing.out.split(MESSAGE).length - 1, 2, failing.out);
  assert.ok(!passing.failed && !passing.out.includes(MESSAGE), passing.out);
});
