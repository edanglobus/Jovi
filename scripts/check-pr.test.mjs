// check-pr.mjs is the CI spec-and-tests gate; it runs as a CLI, so test it as one.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const spec = "Spec: agent-os/specs/2026-12-15-1030-edit-job";

function gate(files, body = spec) {
  return spawnSync("node", ["scripts/check-pr.mjs"], {
    input: files.join("\n"),
    env: { ...process.env, PR_TITLE: "fix(db): something", PR_BODY: body },
    encoding: "utf8",
  });
}

test("code with a .test.ts change passes", () => {
  assert.equal(gate(["apps/api/src/a.ts", "apps/api/src/a.test.ts"]).status, 0);
});

test("code with a scripts .test.mjs change passes (node --test files are tests too)", () => {
  assert.equal(gate(["apps/api/src/a.ts", "scripts/migration-versions.test.mjs"]).status, 0);
});

test("code with no test change fails", () => {
  const run = gate(["apps/api/src/a.ts"]);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /no test file did/);
});
