// The UI lint fence (B341, ADR 0022): apps use @jovi/ui or @jovi/ui/web, never a vendor UI
// package or a raw hex color; inline style on the web warns until B355 makes it an error.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const VENDOR = "use @jovi/ui or @jovi/ui/web";
const HEX = "Raw hex color";
const INLINE = "move it to a class";

// Biome skips plugins on stdin, so the code goes into a short-lived file under the real folder
// (the rules are on by path in biome.json).
const FIXTURE = "ui-fence-fixture-";

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

function lint(folder, code, name = "fence.tsx") {
  // A killed run may leave a fixture behind: clear those of dead runs only.
  for (const entry of readdirSync(folder)) {
    if (!entry.startsWith(FIXTURE)) continue;
    const pid = Number(entry.slice(FIXTURE.length));
    if (pid !== process.pid && isAlive(pid)) continue;
    rmSync(join(folder, entry), { recursive: true, force: true });
  }
  const dir = join(folder, `${FIXTURE}${process.pid}`);
  mkdirSync(dir, { recursive: true });
  try {
    const file = join(dir, name);
    writeFileSync(file, code);
    const run = spawnSync("pnpm", ["exec", "biome", "lint", "--max-diagnostics=50", file], {
      encoding: "utf8",
    });
    return { status: run.status, out: `${run.stdout}${run.stderr}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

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
