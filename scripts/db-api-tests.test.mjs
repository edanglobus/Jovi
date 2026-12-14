// Spec: agent-os/specs/2026-12-14-2030-db-api-tests (acceptance "Running").
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";

const root = resolve(import.meta.dirname, "..");
const apiDir = join(root, "apps/api");
const { parse } = createRequire(join(apiDir, "package.json"))("yaml");

const dbTestFiles = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(".db.test.ts"))
    .map((e) => join(e.parentPath, e.name));

describe("pnpm test:db", () => {
  it("given no TEST_DATABASE_URL, when pnpm test:db runs, then it fails with a message that names TEST_DATABASE_URL", () => {
    const env = { ...process.env };
    delete env.TEST_DATABASE_URL;

    const run = spawnSync("pnpm", ["test:db"], {
      cwd: root,
      env,
      encoding: "utf8",
      timeout: 120_000,
    });

    assert.notEqual(run.status, 0);
    assert.match(`${run.stdout}${run.stderr}`, /TEST_DATABASE_URL/);
    assert.doesNotMatch(run.stderr, /Missing script/);
  });

  it("given pnpm verify on a machine with no Postgres, when it runs, then no *.db.test.ts runs and nothing is skipped", () => {
    const scripts = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts;
    const apiScripts = JSON.parse(readFileSync(join(apiDir, "package.json"), "utf8")).scripts;

    const listed = spawnSync("pnpm", ["exec", "vitest", "list", "--filesOnly"], {
      cwd: apiDir,
      encoding: "utf8",
      timeout: 120_000,
    });
    const dbFiles = dbTestFiles(join(apiDir, "src"));
    const skips = dbFiles.filter((f) =>
      /\.(skip|skipIf|runIf|todo)\b/.test(readFileSync(f, "utf8")),
    );

    assert.equal(listed.status, 0, listed.stderr);
    assert.ok(dbFiles.length > 0, "there are *.db.test.ts files");
    assert.doesNotMatch(listed.stdout, /\.db\.test\.ts/);
    assert.deepEqual(skips, []);
    assert.doesNotMatch(
      `${scripts.verify} ${scripts["verify:changed"]} ${apiScripts.test}`,
      /test:db/,
    );
    assert.ok(apiScripts["test:db"], "@jovi/api has a test:db script");
  });

  it("given CI, when the db job runs, then it runs pnpm test:db after scripts/db-test.sh", () => {
    const ci = parse(readFileSync(join(root, ".github/workflows/ci.yml"), "utf8"));
    const steps = ci.jobs.db.steps.map((s) => s.run ?? "");

    const harness = steps.findIndex((run) => run.includes("scripts/db-test.sh"));
    const apiTests = steps.findIndex((run) => run.includes("pnpm test:db"));
    const step = ci.jobs.db.steps[apiTests];

    assert.ok(harness >= 0, "db job runs scripts/db-test.sh");
    assert.ok(apiTests > harness, "db job runs pnpm test:db after scripts/db-test.sh");
    assert.ok(step.env?.TEST_DATABASE_URL ?? ci.jobs.db.env?.TEST_DATABASE_URL);
  });
});
