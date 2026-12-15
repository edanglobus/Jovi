import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

const script = new URL("./write-report.mjs", import.meta.url).pathname;

/** Runs write-report.mjs with only the env the workflow's Report step has. */
function writeReport(summary, env) {
  const dir = mkdtempSync(join(tmpdir(), "load-report-"));
  try {
    writeFileSync(join(dir, "k6-summary.json"), JSON.stringify(summary));
    const result = spawnSync(
      process.execPath,
      [script, join(dir, "k6-summary.json"), join(dir, "report.md")],
      { env: { PATH: process.env.PATH, ...env }, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    return readFileSync(join(dir, "report.md"), "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("write report", () => {
  it("shows sent requests/s per 60 s step for a full-mode summary with counts and the workflow's MODE=full", () => {
    // 4,500 requests in the 75 step of 60 s: 75 requests/s. k6's own rate is over the whole run.
    const summary = {
      metrics: {
        "http_req_duration{step:75}": { values: { "p(95)": 200 } },
        "http_req_failed{step:75}": { values: { rate: 0.001 } },
        "http_reqs{step:75}": { values: { count: 4500, rate: 9 } },
      },
    };

    const report = writeReport(summary, { MODE: "full", LOAD_USERS: "1000" });

    assert.match(report, /\| 75 requests\/s \| 75 requests\/s \|/);
  });
});
