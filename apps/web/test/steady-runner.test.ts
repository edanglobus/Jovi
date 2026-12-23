// Spec: agent-os/specs/2026-12-23-0350-steady-web-tests (One timeout is one failure). A vitest of
// its own runs the fixture: its tests are meant to fail.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

interface Result {
  title: string;
  status: string;
  failureMessages: string[];
}

const webDir = fileURLToPath(new URL("..", import.meta.url));
const vitestDir = dirname(createRequire(import.meta.url).resolve("vitest/package.json"));
const out = mkdtempSync(join(tmpdir(), "jovi-steady-runner-"));
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe("steady runner", () => {
  let results: Result[];

  beforeAll(() => {
    const report = join(out, "report.json");
    const run = spawnSync(
      process.execPath,
      [
        join(vitestDir, "vitest.mjs"),
        "run",
        "--config=test/steady-runner.fixture.config.ts",
        "--reporter=json",
        `--outputFile=${report}`,
      ],
      { cwd: webDir, encoding: "utf8", env: { PATH: dirname(process.execPath) }, timeout: 100_000 },
    );
    expect(run.signal, run.stderr).toBeNull();
    results = JSON.parse(readFileSync(report, "utf8")).testResults[0].assertionResults;
  }, 120_000);

  const failed = () => results.filter((one) => one.status === "failed");
  const timedOut = (one: Result) => /Test timed out in 200ms/.test(one.failureMessages.join());

  it("Given a page test that runs out of time inside `act`, when the tests after it run, then only that test fails, with its own timeout error", () => {
    const others = failed().filter((one) => one.title !== "stuck");

    expect(results).toHaveLength(6);
    expect(others.map((one) => one.title)).toEqual(["slow"]);
    expect(others.every(timedOut)).toBe(true);
  });

  it("Given a page test whose `act` never ends, when it runs out of time, then the run still ends and only that test's failure says it timed out", () => {
    const stuck = failed().filter((one) => one.title !== "slow" && timedOut(one));

    expect(stuck.map((one) => one.title)).toEqual(["stuck"]);
  });
});
