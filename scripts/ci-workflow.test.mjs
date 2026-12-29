// Spec: agent-os/specs/2026-12-28-0040-fewer-test-minutes (acceptance "Workflows").
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import { JOBS } from "./ci-plan.mjs";

const root = resolve(import.meta.dirname, "..");
const { parse } = createRequire(join(root, "apps/api/package.json"))("yaml");
const workflow = (name) => parse(readFileSync(join(root, `.github/workflows/${name}.yml`), "utf8"));
const runs = (job) => job.steps.map((step) => step.run ?? step.uses).join("\n");

describe("ci.yml", () => {
  const ci = workflow("ci");
  const light = ci.jobs["spec-and-tests"];
  const last = ci.jobs["all-checks"];

  it("Given ci.yml, when it is read, then it runs on PRs (also when turned ready) and by hand, not on pushes", () => {
    assert.deepEqual(Object.keys(ci.on).sort(), ["pull_request", "workflow_dispatch"]);
    assert.ok(ci.on.pull_request.types.includes("ready_for_review"));
    assert.ok(ci.on.pull_request.types.includes("synchronize"));
  });

  it("Given ci.yml, when it is read, then the light checks always run and hold secrets, lint, structure and the plan", () => {
    assert.equal(light.if, undefined);
    for (const part of [
      "gitleaks",
      "biome ci .",
      "check-structure.mjs",
      "scripts/ci-gate.test.mjs",
    ]) {
      assert.ok(runs(light).includes(part), part);
    }
    assert.match(runs(ci.jobs.quality), /pnpm boundaries/);
    assert.match(runs(light), /--no-renames[^\n]*\n[\s\S]*ci-plan\.mjs/);
    assert.doesNotMatch(JSON.stringify(light.steps), /continue-on-error/);
  });

  it("Given ci.yml, when it is read, then each planned job follows the plan", () => {
    for (const job of JOBS) {
      assert.equal(ci.jobs[job].if, `needs.spec-and-tests.outputs.${job} == 'true'`);
      assert.deepEqual([ci.jobs[job].needs].flat(), ["spec-and-tests"]);
      assert.equal(light.outputs[job], `\${{ steps.plan.outputs.${job} }}`);
    }
  });

  it("Given ci.yml, when it is read, then every job is in the last check, which always runs and is named after what ran", () => {
    const others = Object.keys(ci.jobs).filter((name) => !["all-checks", "tell"].includes(name));

    assert.deepEqual([...last.needs].sort(), others.sort());
    assert.equal(last.if, "always()");
    assert.match(runs(last), /node scripts\/ci-gate\.mjs/);
    assert.match(
      last.name,
      /github\.event\.pull_request\.draft && 'draft-checks' \|\| github\.base_ref == 'pre-develop' && 'all-checks' \|\| 'release-checks'/,
    );
  });

  it("Given a red full run on pre-develop, when it ends, then an issue says so", () => {
    const { tell } = ci.jobs;

    assert.equal(tell.needs, "all-checks");
    assert.match(tell.if, /^failure\(\) && github\.event_name == 'workflow_dispatch'/);
    assert.deepEqual(tell.permissions, { issues: "write" });
    assert.match(runs(tell), /gh issue create/);
  });
});

describe("full-run.yml", () => {
  it("Given a merge into pre-develop, when the workflow runs, then it starts ci.yml there only when the check says it is due", () => {
    const full = workflow("full-run");
    const start = full.jobs.start.steps.at(-1);

    assert.deepEqual(full.on, { push: { branches: ["pre-develop"] } });
    assert.equal(start.if, "steps.check.outputs.due == 'true'");
    assert.equal(start.run, "gh workflow run ci.yml --ref pre-develop");
    assert.deepEqual(full.permissions, { contents: "read", actions: "write" });
  });
});

describe("tests before a release", () => {
  it("Given a draft PR into develop, when CI runs, then the browser and phone tests wait until it is ready", () => {
    for (const [name, job] of [
      ["browser-test", "browser"],
      ["phone-test", "phone"],
    ]) {
      const file = workflow(name);
      assert.ok(file.on.pull_request.types.includes("ready_for_review"), name);
      assert.match(
        file.jobs[job].if,
        /\(github\.base_ref == 'develop' && !github\.event\.pull_request\.draft\)/,
      );
    }
    // Required on develop: a skipped draft run must not carry the name the rules ask for.
    assert.match(workflow("browser-test").jobs.browser.name, /draft && 'browser \(draft\)'/);
  });
});
