import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { compare } from "./compare.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));

/** A baseline or run in the baseline.json shape; phone values measured unless set to null. */
function measures({ js = 100_000, css = 20_000, lcp = 2000, coldStart = 900, fps = 60 } = {}) {
  const phone = (value) =>
    value === null ? { value: null, how: "manual" } : { value, device: "Pixel 8", build: "1.4.0" };
  return {
    web: {
      jsGzipBytes: js,
      cssGzipBytes: css,
      jsRawBytes: js * 3,
      cssRawBytes: css * 4,
      lcpMs: { median: lcp },
    },
    phone: { coldStartMs: phone(coldStart), jobListFps: phone(fps) },
  };
}

const statusOf = (result, name) => result.metrics.find((metric) => metric.name === name)?.status;

describe("compare", () => {
  it("given a baseline and a new run, when the web JS gzip size, CSS gzip size, LCP median or phone cold start is more than 10% worse, then that metric fails and the verdict is fail", () => {
    const baseline = measures();
    const cases = [
      ["web.jsGzipBytes", measures({ js: 110_001 })],
      ["web.cssGzipBytes", measures({ css: 22_001 })],
      ["web.lcpMs.median", measures({ lcp: 2201 })],
      ["phone.coldStartMs", measures({ coldStart: 991 })],
    ];

    const results = cases.map(([name, run]) => [name, compare(baseline, run)]);

    for (const [name, result] of results) {
      assert.equal(statusOf(result, name), "fail", name);
      assert.equal(result.verdict, "fail", name);
      const others = result.metrics.filter((metric) => metric.name !== name);
      assert.ok(
        others.every((metric) => metric.status === "pass"),
        name,
      );
    }
  });

  it("given a metric exactly 10% worse, or better than the baseline, when compared, then it passes", () => {
    const baseline = measures();
    const tenWorse = measures({ js: 110_000, css: 22_000, lcp: 2200, coldStart: 990, fps: 60 });
    const better = measures({ js: 90_000, css: 15_000, lcp: 1500, coldStart: 700, fps: 60 });

    const worseResult = compare(baseline, tenWorse);
    const betterResult = compare(baseline, better);

    for (const result of [worseResult, betterResult]) {
      assert.equal(result.verdict, "pass");
      assert.equal(result.metrics.length, 5);
      assert.ok(result.metrics.every((metric) => metric.status === "pass"));
    }
  });

  it("given a job list fps that rounds below 60 in the new run, when compared, then it fails", () => {
    const baseline = measures();

    const low = compare(baseline, measures({ fps: 59.4 }));
    const roundsUp = compare(baseline, measures({ fps: 59.5 }));

    assert.equal(statusOf(low, "phone.jobListFps"), "fail");
    assert.equal(low.verdict, "fail");
    assert.equal(statusOf(roundsUp, "phone.jobListFps"), "pass");
    assert.equal(roundsUp.verdict, "pass");
  });

  it("given a phone metric that is null in the baseline or the new run, when compared, then it is listed as not measured, and the verdict is incomplete (never pass) when every measured metric passes", () => {
    const nullBaseline = measures({ coldStart: null, fps: null });
    const nullRun = measures({ fps: null });

    const fromBaseline = compare(nullBaseline, measures());
    const fromRun = compare(measures(), nullRun);
    const failing = compare(nullBaseline, measures({ js: 200_000 }));

    assert.equal(statusOf(fromBaseline, "phone.coldStartMs"), "not measured");
    assert.equal(statusOf(fromBaseline, "phone.jobListFps"), "not measured");
    assert.equal(fromBaseline.verdict, "incomplete");
    assert.equal(statusOf(fromRun, "phone.jobListFps"), "not measured");
    assert.equal(statusOf(fromRun, "phone.coldStartMs"), "pass");
    assert.equal(fromRun.verdict, "incomplete");
    assert.equal(failing.verdict, "fail");
  });

  it("given pnpm perf:compare, when the verdict is fail or incomplete, then it exits non-zero and prints one line per metric with baseline, new value and change in %", () => {
    const folder = mkdtempSync(join(tmpdir(), "perf-compare-"));
    const baselineFile = join(folder, "baseline.json");
    const failRun = join(folder, "fail.json");
    const incompleteRun = join(folder, "incomplete.json");
    writeFileSync(baselineFile, JSON.stringify(measures()));
    writeFileSync(failRun, JSON.stringify(measures({ js: 125_000 })));
    writeFileSync(incompleteRun, JSON.stringify(measures({ fps: null })));
    const run = (file) =>
      spawnSync("pnpm", ["--silent", "perf:compare", file, "--baseline", baselineFile], {
        cwd: root,
        encoding: "utf8",
        timeout: 60_000,
      });

    const failed = run(failRun);
    const incomplete = run(incompleteRun);

    assert.notEqual(failed.status, 0);
    assert.notEqual(incomplete.status, 0);
    const lines = failed.stdout.split("\n");
    const jsLine = lines.find((line) => line.includes("web.jsGzipBytes"));
    assert.ok(jsLine, failed.stdout + failed.stderr);
    assert.match(jsLine, /100000/);
    assert.match(jsLine, /125000/);
    assert.match(jsLine, /\+?25(\.0)?\s?%/);
    for (const name of [
      "web.cssGzipBytes",
      "web.lcpMs.median",
      "phone.coldStartMs",
      "phone.jobListFps",
    ]) {
      assert.equal(lines.filter((line) => line.includes(name)).length, 1, name);
    }
    assert.match(failed.stdout, /\bfail\b/);
    assert.match(incomplete.stdout, /not measured/);
    assert.match(incomplete.stdout, /incomplete/);
  });
});
