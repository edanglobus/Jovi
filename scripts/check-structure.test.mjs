// Acceptance: agent-os/specs/2026-12-14-2340-dom-test-pairing/acceptance.md
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";

// A git hook in a worktree sets GIT_DIR, and these repos would then write into this one.
for (const key of Object.keys(process.env)) if (key.startsWith("GIT_")) delete process.env[key];

const SCRIPT = resolve(import.meta.dirname, "check-structure.mjs");

// Small git repo with the given files; runs `pnpm structure`'s script inside it.
function runStructure(paths) {
  const dir = mkdtempSync(join(tmpdir(), "structure-"));
  spawnSync("git", ["init", "-q"], { cwd: dir });
  for (const path of paths) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), "");
  }
  const run = spawnSync("node", [SCRIPT], { cwd: dir, encoding: "utf8" });
  return { code: run.status, output: run.stderr + run.stdout };
}

// No index.ts here, so only the pairing rule can save the test file.
const FOLDER = "apps/web/src/lib";

describe("structure check: test files pair with their source", () => {
  it("given Thing.dom.test.tsx next to Thing.tsx, when pnpm structure runs, then it passes", () => {
    const result = runStructure([`${FOLDER}/Thing.tsx`, `${FOLDER}/Thing.dom.test.tsx`]);

    assert.equal(result.code, 0, result.output);
  });

  it("given Thing.dom.test.tsx with no Thing.ts(x) and no index.ts in its folder, when pnpm structure runs, then it fails naming that file", () => {
    const result = runStructure(["apps/web/src/lib/Orphan.dom.test.tsx"]);

    assert.notEqual(result.code, 0);
    assert.match(result.output, /apps\/web\/src\/lib\/Orphan\.dom\.test\.tsx/);
  });

  it("given thing.db.test.ts next to thing.ts, when pnpm structure runs, then it passes", () => {
    const result = runStructure([
      "apps/api/src/platform/thing.ts",
      "apps/api/src/platform/thing.db.test.ts",
    ]);

    assert.equal(result.code, 0, result.output);
  });
});
