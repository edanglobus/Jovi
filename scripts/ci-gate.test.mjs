// Spec: agent-os/specs/2026-12-28-0040-fewer-test-minutes (acceptance "The last check").
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("ci-gate.mjs", import.meta.url));
const gate = (needs) =>
  spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: { ...process.env, NEEDS: JSON.stringify(needs) },
  });
const light = (outputs) => ({ result: "success", outputs });

describe("the last check", () => {
  it("Given every planned check passed and the others were skipped, when the last check runs, then it passes", () => {
    const run = gate({
      "spec-and-tests": light({ quality: "true", db: "false" }),
      quality: { result: "success" },
      db: { result: "skipped" },
    });

    assert.equal(run.status, 0, run.stderr);
  });

  for (const result of ["failure", "cancelled", "skipped"]) {
    it(`Given a planned check ended as ${result}, when the last check runs, then it fails and names it`, () => {
      const run = gate({ "spec-and-tests": light({ quality: "true" }), quality: { result } });

      assert.equal(run.status, 1);
      assert.match(run.stderr, new RegExp(`quality: ${result}`));
    });
  }

  it("Given the light checks failed or gave no plan, when the last check runs, then it fails", () => {
    const skipped = { quality: { result: "skipped" } };

    assert.equal(gate({}).status, 1);
    assert.equal(gate({ "spec-and-tests": { result: "failure" }, ...skipped }).status, 1);
    assert.equal(gate({ "spec-and-tests": { result: "cancelled" }, ...skipped }).status, 1);
    assert.equal(gate({ "spec-and-tests": light({}), ...skipped }).status, 1);
  });
});
