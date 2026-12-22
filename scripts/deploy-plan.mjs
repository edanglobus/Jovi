// Decides what a Deploy workflow run does: which environments, which image, may it build.
// Why build once: agent-os/decisions/0009-build-once-promote.md. Tests: deploy-plan.test.mjs.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// The only branch that may deploy each environment (matches the cloud trust in Terraform).
const BRANCH_OF = { dev: "develop", staging: "main", prod: "main" };
const PUSH_TARGETS = { "refs/heads/develop": ["dev"], "refs/heads/main": ["staging", "prod"] };
const SHA = /^[0-9a-f]{7,40}$/;

// Dev only: no other hosted database exists yet. A rollback skips it, because an older commit
// does not have the newer migrations and `db push` refuses that.
const migratesDev = (environments, version) => environments.includes("dev") && !version;

export function planDeploy({ event, ref, environment, version }) {
  if (event !== "workflow_dispatch") {
    const environments = PUSH_TARGETS[ref] ?? [];
    return {
      environments,
      mayBuild: true,
      migrateDev: migratesDev(environments),
      version: undefined,
    };
  }

  const branch = BRANCH_OF[environment];
  if (!branch) throw new Error(`Unknown environment "${environment}".`);
  if (ref !== `refs/heads/${branch}`) {
    throw new Error(`${environment} deploys only from ${branch}. Run the workflow on ${branch}.`);
  }
  if (version && !SHA.test(version)) {
    throw new Error(`Version "${version}" must be a commit sha (7-40 hex characters).`);
  }
  // An older version is a rollback: reuse its image, never build.
  return {
    environments: [environment],
    mayBuild: !version,
    migrateDev: migratesDev([environment], version),
    version: version || undefined,
  };
}

// The tree hash is the code itself, so a merge commit with the same code finds the same image.
export function imageTags({ tree, sha }) {
  return { code: `code-${tree}`, commit: `commit-${sha}`, release: `release-${sha}` };
}

export function treeOf(commit, cwd = process.cwd()) {
  return execFileSync("git", ["rev-parse", `${commit}^{tree}`], { cwd, encoding: "utf8" }).trim();
}

// A rollback may only use a commit already on this branch, so prod never gets code that skipped
// main (and staging).
export function assertOnBranch(sha, branchTip = "HEAD", cwd = process.cwd()) {
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", sha, branchTip], { cwd, stdio: "ignore" });
  } catch {
    throw new Error(
      `Commit ${sha} is not on this branch. Roll back only to a commit it already has.`,
    );
  }
}

function shaOf(commit) {
  return execFileSync("git", ["rev-parse", `${commit}^{commit}`], { encoding: "utf8" }).trim();
}

// pathToFileURL handles spaces; if this never ran, every deploy would be skipped silently.
const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
if (isMain) {
  try {
    const plan = planDeploy({
      event: process.env.GITHUB_EVENT_NAME,
      ref: process.env.GITHUB_REF,
      environment: process.env.INPUT_ENVIRONMENT,
      version: process.env.INPUT_VERSION,
    });
    const sha = shaOf(plan.version ?? "HEAD");
    if (plan.version) assertOnBranch(sha);
    const tags = imageTags({ tree: treeOf(sha), sha });
    const outputs = {
      dev: plan.environments.includes("dev"),
      staging: plan.environments.includes("staging"),
      prod: plan.environments.includes("prod"),
      may_build: plan.mayBuild,
      migrate_dev: plan.migrateDev,
      sha,
      code_tag: tags.code,
      commit_tag: tags.commit,
      release_tag: tags.release,
    };
    const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}`);
    process.stdout.write(`${lines.join("\n")}\n`);
    if (process.env.GITHUB_OUTPUT)
      appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join("\n")}\n`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
