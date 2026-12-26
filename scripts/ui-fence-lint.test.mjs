// The UI lint fence (B341, ADR 0022): apps use @jovi/ui or @jovi/ui/web, never a vendor UI
// package or a raw hex color; inline style on the web warns until B355 makes it an error.
import assert from "node:assert/strict";
import { test } from "node:test";
import { lintInCopy } from "./lint/lint-in-copy.mjs";

const VENDOR = "use @jovi/ui or @jovi/ui/web";
const HEX = "Raw hex color";
const INLINE = "move it to a class";

const lint = (folder, code, name = "fence.tsx") => lintInCopy(folder, name, code);

const count = (out, text) => out.split(text).length - 1;

const vendorImports = `import { Dialog } from "@base-ui/react";
import { Root } from "@radix-ui/react-dialog";
import { Check } from "lucide-react";
import { useReactTable } from "@tanstack/react-table";
import { Slot } from "@rn-primitives/slot";
import { withUniwind } from "uniwind";

export const used = [Dialog, Root, Check, useReactTable, Slot, withUniwind];
`;

test("given a file in apps/web/src or apps/mobile/src importing a vendor UI package, when lint runs, then it fails and says use @jovi/ui or @jovi/ui/web", () => {
  for (const path of ["apps/web/src", "apps/mobile/src"]) {
    const { status, out } = lint(path, vendorImports, "fence.ts");
    assert.notEqual(status, 0, `${path}: lint should fail\n${out}`);
    assert.equal(count(out, VENDOR), 6, `${path}: ${out}`);
  }
});

test("given the same imports in packages/ui/src, when lint runs, then it passes", () => {
  const { status, out } = lint("packages/ui/src", vendorImports, "fence.ts");
  assert.equal(status, 0, out);
  assert.equal(count(out, VENDOR), 0, out);
});

const rawHex = `const shade = "#ABCDEF";
export const s = {
  a: "#0E1B2B",
  b: '#fff',
  c: \`\${shade}80 #ABCDEF80\`,
};
export const Swatch = () => <span color="#155EEF" />;
`;

test("given raw hex colors in a string, JSX string or template in apps/web/src or apps/mobile/src, when lint runs, then each is an error that says use a token", () => {
  for (const path of ["apps/web/src", "apps/mobile/src"]) {
    const { status, out } = lint(path, rawHex);
    assert.notEqual(status, 0, `${path}: lint should fail\n${out}`);
    assert.equal(count(out, HEX), 5, `${path}: ${out}`);
  }
});

test('given "var(--color-ink)" or "job 1043", when lint runs, then there is no hex error', () => {
  const { status, out } = lint(
    "apps/web/src",
    `export const s = { a: "var(--color-ink)", b: "job 1043", c: \`page \${2}\` };\n`,
  );
  assert.equal(status, 0, out);
  assert.equal(count(out, HEX), 0, out);
});

test("given style={{ padding: 4 }} in apps/web/src, when lint runs, then it warns (exit 0) and says move it to a class; style={box} does not warn", () => {
  const inline = lint("apps/web/src", "export const Box = () => <div style={{ padding: 4 }} />;\n");
  assert.equal(inline.status, 0, inline.out);
  assert.equal(count(inline.out, INLINE), 1, inline.out);
  assert.match(inline.out, /warn/i);

  const named = lint(
    "apps/web/src",
    "const box = { padding: 4 };\nexport const Box = () => <div style={box} />;\n",
  );
  assert.equal(named.status, 0, named.out);
  assert.equal(count(named.out, INLINE), 0, named.out);
});

// The phone part of the fence (B349): classes are only scanned in packages/ui.
const PHONE_INLINE = /StyleSheet[^\n]*@jovi\/ui|@jovi\/ui[^\n]*StyleSheet/g;
const PHONE_CLASS = /class[^\n]*only[^\n]*packages\/ui/gi;
const times = (out, pattern) => [...out.matchAll(pattern)].length;

test("given style={{ padding: 4 }} in apps/mobile/src, when lint runs, then it warns (exit 0) and says to use StyleSheet or a @jovi/ui component; style={styles.x} does not warn", () => {
  const inline = lint(
    "apps/mobile/src",
    "export const Box = () => <View style={{ padding: 4 }} />;\n",
  );
  const named = lint("apps/mobile/src", "export const Box = () => <View style={styles.x} />;\n");

  assert.equal(inline.status, 0, inline.out);
  assert.equal(times(inline.out, PHONE_INLINE), 1, inline.out);
  assert.match(inline.out, /warn/i);
  assert.equal(count(inline.out, INLINE), 0, `the web's message on the phone\n${inline.out}`);
  assert.equal(named.status, 0, named.out);
  assert.equal(times(named.out, PHONE_INLINE), 0, named.out);
});

test('given className="p-4" in apps/mobile/src, when lint runs, then it is an error that says classes work only in packages/ui; the same in packages/ui/src passes', () => {
  const code = 'export const Box = () => <View className="p-4" />;\n';

  const app = lint("apps/mobile/src", code);
  const ui = lint("packages/ui/src", code);

  assert.notEqual(app.status, 0, `lint should fail\n${app.out}`);
  assert.equal(times(app.out, PHONE_CLASS), 1, app.out);
  assert.equal(ui.status, 0, ui.out);
});

test("given apps/mobile/metro.config.js importing uniwind/metro, when lint runs, then it passes; the same import in apps/mobile/src still fails", () => {
  // `import`, not `require`: Biome's noRestrictedImports does not look at `require`.
  const code = `import { withUniwindConfig } from "uniwind/metro";

export const config = withUniwindConfig({}, { cssEntryFile: "styles.css" });
`;

  const config = lint("apps/mobile", code, "metro.config.js");
  const source = lint("apps/mobile/src", code, "fence.js");

  assert.equal(config.status, 0, config.out);
  assert.notEqual(source.status, 0, `lint should fail\n${source.out}`);
  assert.equal(count(source.out, VENDOR), 1, source.out);
});

// Spec: agent-os/specs/2026-12-22-2011-phone-primitives (left from B349's review).
const phoneImports = `import * as Haptics from "expo-haptics";
import { useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

export const used = [Haptics, useSharedValue, scheduleOnRN];
`;

test("given expo-haptics, react-native-reanimated or react-native-worklets imported in apps/mobile/src or apps/web/src, when lint runs, then it fails; in packages/ui/src it passes", () => {
  for (const path of ["apps/mobile/src", "apps/web/src"]) {
    const { status, out } = lint(path, phoneImports, "fence.ts");
    assert.notEqual(status, 0, `${path}: lint should fail\n${out}`);
    assert.equal(count(out, VENDOR), 3, `${path}: ${out}`);
  }

  const ui = lint("packages/ui/src", phoneImports, "fence.ts");
  assert.equal(ui.status, 0, ui.out);
});

test("given style={[styles.x, { padding: 4 }]} or style={() => [styles.x, { padding: 4 }]} in apps/mobile/src, when lint runs, then it warns (exit 0); style={[styles.x, styles.y]} does not warn", () => {
  const box = (style) => `export const Box = () => <Pressable style={${style}} />;\n`;

  for (const style of ["[styles.x, { padding: 4 }]", "() => [styles.x, { padding: 4 }]"]) {
    const { status, out } = lint("apps/mobile/src", box(style));
    assert.equal(status, 0, out);
    assert.equal(times(out, PHONE_INLINE), 1, `${style}\n${out}`);
    assert.match(out, /warn/i);
  }

  const named = lint("apps/mobile/src", box("[styles.x, styles.y]"));
  assert.equal(named.status, 0, named.out);
  assert.equal(times(named.out, PHONE_INLINE), 0, named.out);
});

test("given a color from `tokens.color` or `colors` in apps/mobile/src or a phone file of packages/ui, when lint runs, then it is an error that says themed() or useColors() (B674); a color of the hook passes", () => {
  const FIXED = "A fixed color stays light in Dark";
  const fixed = `import { colors, tokens } from "@jovi/shared";

export const a = tokens.color.semantic.text.primary;
export const b = colors.ink;
`;
  const themed = `import { tokens } from "@jovi/shared";
import { themed } from "@jovi/ui";

export const useStyles = themed((colors) => ({
  a: { color: colors.text.primary, padding: tokens.space[4] },
}));
`;
  for (const path of ["apps/mobile/src", "packages/ui/src/components"]) {
    const { status, out } = lint(path, fixed, "fence.ts");
    assert.notEqual(status, 0, `${path}: lint should fail\n${out}`);
    assert.equal(count(out, FIXED), 2, `${path}: ${out}`);
  }
  for (const [path, code] of [
    ["apps/mobile/src", themed],
    ["packages/ui/src/web", fixed],
  ]) {
    const { status, out } = lint(path, code, "fence.ts");
    assert.equal(status, 0, `${path}: ${out}`);
  }
});
