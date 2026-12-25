// Acceptance: agent-os/specs/2026-12-12-1830-build-once-deploy/acceptance.md and
// agent-os/specs/2026-12-22-1700-safer-dev-deploys/acceptance.md ("Order")
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { assertOnBranch, imageTags, planDeploy, treeOf } from "./deploy-plan.mjs";

// A git hook in a worktree sets GIT_DIR, and these repos would then write into this one.
for (const key of Object.keys(process.env)) if (key.startsWith("GIT_")) delete process.env[key];

const SHA = "a".repeat(40);

describe("which environments a run deploys", () => {
  it("given a push to develop, only dev deploys and a build is allowed", () => {
    const plan = planDeploy({ event: "push", ref: "refs/heads/develop" });

    assert.deepEqual(plan.environments, ["dev"]);
    assert.equal(plan.mayBuild, true);
  });

  it("given a push to main, staging deploys, then prod", () => {
    const plan = planDeploy({ event: "push", ref: "refs/heads/main" });

    assert.deepEqual(plan.environments, ["staging", "prod"]);
  });

  it("given a push to main, a build is allowed only for code develop never built (a hotfix)", () => {
    const plan = planDeploy({ event: "push", ref: "refs/heads/main" });

    // The image job builds only when no code-<tree> image exists (checked in the workflow tests).
    assert.equal(plan.mayBuild, true);
  });

  it("given a push to any other branch, nothing deploys", () => {
    const plan = planDeploy({ event: "push", ref: "refs/heads/pre-develop" });

    assert.deepEqual(plan.environments, []);
  });

  it("given a manual run on main for prod with an older version, only prod deploys and nothing is built", () => {
    const plan = planDeploy({
      event: "workflow_dispatch",
      ref: "refs/heads/main",
      environment: "prod",
      version: "abc1234",
    });

    assert.deepEqual(plan.environments, ["prod"]);
    assert.equal(plan.mayBuild, false);
    assert.equal(plan.version, "abc1234");
  });

  it("given a manual run on develop that asks for prod, it fails", () => {
    assert.throws(
      () =>
        planDeploy({ event: "workflow_dispatch", ref: "refs/heads/develop", environment: "prod" }),
      /prod deploys only from main/,
    );
  });

  it("given a manual run with a version that is not a commit sha, it fails", () => {
    assert.throws(
      () =>
        planDeploy({
          event: "workflow_dispatch",
          ref: "refs/heads/main",
          environment: "staging",
          version: "main; rm -rf /",
        }),
      /commit sha/,
    );
  });
});

describe("when a run migrates the dev database", () => {
  it("Given a push to develop, when the deploy is planned, then migrations run", () => {
    assert.equal(planDeploy({ event: "push", ref: "refs/heads/develop" }).migrateDev, true);
  });

  it("Given a rollback to an older commit on dev, when the deploy is planned, then migrations are skipped", () => {
    const run = { event: "workflow_dispatch", ref: "refs/heads/develop", environment: "dev" };

    assert.equal(planDeploy({ ...run, version: "abc1234" }).migrateDev, false);
    assert.equal(planDeploy({ ...run, version: "" }).migrateDev, true);
  });

  it("Given a push to main, when the deploy is planned, then dev migrations are skipped", () => {
    assert.equal(planDeploy({ event: "push", ref: "refs/heads/main" }).migrateDev, false);
  });
});

describe("one image per code", () => {
  const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

  function repoWithMergedDevelop() {
    const dir = mkdtempSync(join(tmpdir(), "deploy-plan-"));
    git(dir, "init", "-q", "-b", "main");
    git(dir, "config", "user.email", "test@example.com");
    git(dir, "config", "user.name", "test");
    git(dir, "commit", "-q", "--allow-empty", "-m", "start");
    git(dir, "switch", "-q", "-c", "develop");
    execFileSync("sh", ["-c", "echo one > a.txt && git add a.txt && git commit -q -m one"], {
      cwd: dir,
    });
    const developSha = git(dir, "rev-parse", "HEAD");
    git(dir, "switch", "-q", "main");
    git(dir, "merge", "-q", "--no-ff", "-m", "promote", "develop");
    return { dir, developSha, mainSha: git(dir, "rev-parse", "HEAD") };
  }

  it("given a commit on develop merged into main with a merge commit, both get the same image tag", () => {
    const { dir, developSha, mainSha } = repoWithMergedDevelop();

    const onDevelop = imageTags({ tree: treeOf(developSha, dir), sha: developSha });
    const onMain = imageTags({ tree: treeOf(mainSha, dir), sha: mainSha });

    assert.notEqual(developSha, mainSha);
    assert.equal(onMain.code, onDevelop.code);
  });

  it("given two commits with different code, the image tags differ", () => {
    const { dir, developSha } = repoWithMergedDevelop();
    const startSha = git(dir, "rev-parse", `${developSha}~1`);

    const before = imageTags({ tree: treeOf(startSha, dir), sha: startSha });
    const after = imageTags({ tree: treeOf(developSha, dir), sha: developSha });

    assert.notEqual(before.code, after.code);
  });

  it("given a rollback on main to a commit that is only on develop, it fails", () => {
    const { dir, mainSha } = repoWithMergedDevelop();
    git(dir, "switch", "-q", "develop");
    execFileSync("sh", ["-c", "echo two > a.txt && git commit -q -am two"], { cwd: dir });
    const developOnly = git(dir, "rev-parse", "HEAD");

    assert.throws(() => assertOnBranch(developOnly, "main", dir), /not on this branch/);
    assert.doesNotThrow(() => assertOnBranch(git(dir, "rev-parse", `${mainSha}^2`), "main", dir));
  });

  it("gives each tag a readable prefix", () => {
    const tags = imageTags({ tree: "b".repeat(40), sha: SHA });

    assert.equal(tags.code, `code-${"b".repeat(40)}`);
    assert.equal(tags.commit, `commit-${SHA}`);
    assert.equal(tags.release, `release-${SHA}`);
  });
});

describe("the workflow never rebuilds per environment", () => {
  const read = (name) =>
    readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), "utf8");
  const deploy = read("deploy.yml");
  const deployEnv = read("deploy-env.yml");

  // Top-level jobs are keys indented by two spaces under "jobs:".
  function jobs(workflow) {
    const body = workflow.split(/^jobs:\n/m)[1];
    const blocks = {};
    let current = null;
    for (const line of body.split("\n")) {
      const key = line.match(/^ {2}([\w-]+):\s*$/)?.[1];
      if (key) current = key;
      if (current) blocks[current] = `${blocks[current] ?? ""}${line}\n`;
    }
    return blocks;
  }

  const deployJobs = jobs(deploy);
  const envJobs = ["dev", "staging", "prod"];

  it("given the deploy workflows, docker build and push appear only in the image jobs, each its own image", () => {
    const withDocker = Object.entries(deployJobs)
      .filter(([, text]) => /docker (build|push)/.test(text))
      .map(([name]) => name);

    assert.deepEqual(withDocker, ["image", "backup-image"]);
    assert.doesNotMatch(deployJobs["backup-image"], /apps\/api\/Dockerfile/);
    assert.doesNotMatch(deployEnv, /docker (build|push)/);
  });

  it("given the deploy workflows, every environment deploys the image digest from the image job", () => {
    for (const env of envJobs) {
      assert.match(deployJobs[env], /uses: \.\/\.github\/workflows\/deploy-env\.yml/, env);
      assert.match(deployJobs[env], /image: \$\{\{ needs\.image\.outputs\.image \}\}/, env);
    }
    assert.match(deployEnv, /--image="\$IMAGE"/);
    assert.match(deployEnv, /@sha256:/);
  });

  // The prod reviewer itself is a GitHub environment setting (infra/README.md), not in this file.
  it("given the deploy workflows, prod runs only after staging and calls the prod environment", () => {
    assert.match(deployJobs.prod, /needs: \[plan, image, staging\]/);
    assert.match(deployJobs.prod, /environment: prod/);
    assert.match(deployEnv, /environment: \$\{\{ inputs\.environment \}\}/);
  });

  it("given the deploy workflows, the image job builds only when the image is missing and building is allowed", () => {
    const image = deployJobs.image;

    assert.match(image, /environment: build/);
    assert.match(image, /if: steps\.find\.outputs\.digest == ''/);
    assert.match(image, /MAY_BUILD/);
  });

  it("Given deploy.yml, when it is read, then dev deploys only after the image and the migrations, and never after a failed or cancelled migration", () => {
    const migrate = deployJobs["migrate-dev"];
    assert.match(migrate, /needs: \[plan, image\]/);
    assert.match(migrate, /if: needs\.plan\.outputs\.migrate_dev == 'true'/);
    assert.match(migrate, /uses: \.\/\.github\/workflows\/db-migrate\.yml/);
    // Environment secrets reach a reusable workflow only this way.
    assert.match(migrate, /secrets: inherit/);

    assert.match(deployJobs.dev, /needs: \[plan, image, migrate-dev\]/);
    assert.match(deployJobs.dev, /!cancelled\(\) && needs\.plan\.outputs\.dev == 'true'/);
    assert.match(deployJobs.dev, /needs\.image\.result == 'success'/);
    // Skipped passes only for a planned skip (a rollback), so it is checked with the plan.
    assert.match(
      deployJobs.dev,
      /needs\.migrate-dev\.result == 'success' \|\| needs\.plan\.outputs\.migrate_dev != 'true'/,
    );
    assert.match(deployJobs.dev, /secrets: inherit/);
  });

  it("Given deploy-env.yml, when it is read, then the new version gets no traffic until the smoke test passed", () => {
    const deployStep = deployEnv.indexOf("gcloud run deploy jovi-api");
    const smokeStep = deployEnv.indexOf("node scripts/deploy-smoke.mjs");
    const switchStep = deployEnv.indexOf("- name: Switch traffic to the new version");

    assert.ok(deployStep > 0 && deployStep < smokeStep && smokeStep < switchStep);
    assert.match(deployEnv, /--no-traffic --tag=next/);
    assert.match(deployEnv, /deploy-smoke\.mjs \|\| \{[^}]*exit 1\n/);
    assert.ok(deployEnv.indexOf("--to-latest") > switchStep);
    assert.match(deployEnv.slice(switchStep), /--to-latest/);
    assert.doesNotMatch(deployEnv, /continue-on-error|if: (always|failure)/);
    assert.match(deployEnv, /SMOKE_PASSWORD: \$\{\{ secrets\.SMOKE_PASSWORD \}\}/);
  });

  it("Given db-migrate.yml, when it is read, then it runs only from the deploy or by hand, so it never races a deploy", () => {
    const triggers = read("db-migrate.yml").match(/^on:\n([\s\S]*?)^permissions:/m)[1];

    assert.match(triggers, /^ {2}workflow_call:/m);
    assert.match(triggers, /^ {2}workflow_dispatch:/m);
    assert.doesNotMatch(triggers, /push:/);
  });

  it("keeps cloud credentials out of the docker build context", () => {
    const ignore = readFileSync(new URL("../.dockerignore", import.meta.url), "utf8");

    assert.match(ignore, /^gha-creds-\*\.json$/m);
  });
});

// Spec: agent-os/specs/2026-12-22-2308-help-screens (B328): the web shows the commit it was built from.
describe("the web build knows its commit", () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

  it("given a web build with commit a1b2c3d, the Dockerfile takes it as a build arg before the web build and deploy.yml passes it", () => {
    const dockerfile = read("apps/api/Dockerfile");
    const deploy = read(".github/workflows/deploy.yml");

    const arg = dockerfile.indexOf("ARG JOVI_BUILD_ONLY_COMMIT");

    assert.ok(arg > -1, "the Dockerfile has ARG JOVI_BUILD_ONLY_COMMIT");
    assert.ok(arg < dockerfile.indexOf("pnpm --filter @jovi/web build"), "before the web build");
    assert.ok(
      arg > dockerfile.indexOf("pnpm install"),
      "after the install, or no commit reuses it",
    );
    assert.match(deploy, /docker build[\s\S]{0,200}--build-arg "?JOVI_BUILD_ONLY_COMMIT=/);
  });

  it("given version 1.0.0, the web package has the same version as the phone app", () => {
    const web = JSON.parse(read("apps/web/package.json")).version;
    const phone = JSON.parse(read("apps/mobile/app.json")).expo.version;

    assert.equal(web, "1.0.0");
    assert.equal(phone, web);
  });
});
