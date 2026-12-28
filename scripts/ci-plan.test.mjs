// Spec: agent-os/specs/2026-12-28-0040-fewer-test-minutes (acceptance "The plan").
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { JOBS, PACKAGES, plan, planFile } from "./ci-plan.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const forPr = (...files) =>
  plan({ event: "pull_request", base: "pre-develop", draft: false, files });
const everything = { packages: PACKAGES, jobs: JOBS };
const nothing = { packages: [], jobs: [] };

describe("the plan", () => {
  it("Given a PR into develop or main, or a run by hand, when the plan is made, then every check runs", () => {
    const files = ["agent-os/learnings.md"];

    for (const base of ["develop", "main"]) {
      assert.deepEqual(plan({ event: "pull_request", base, draft: false, files }), everything);
    }
    assert.deepEqual(plan({ event: "workflow_dispatch", files: [] }), everything);
  });

  it("Given a draft PR, when the plan is made, then only the light checks run", () => {
    for (const base of ["pre-develop", "develop"]) {
      const draft = plan({ event: "pull_request", base, draft: true, files: ["package.json"] });
      assert.deepEqual(draft, nothing);
    }
  });

  it("Given only docs or designs changed, when the plan is made, then only the light checks run", () => {
    const docs = [
      "agent-os/learnings.md",
      "design/v4/today/a.png",
      "apps/api/AGENTS.md",
      "README.md",
    ];

    assert.deepEqual(forPr(...docs), nothing);
  });

  it("Given a change in one app or package, when the plan is made, then its own tests and the tests of everything that uses or reads it run", () => {
    assert.deepEqual(forPr("apps/web/src/start.ts"), {
      packages: ["web"],
      jobs: ["quality", "docker"],
    });
    assert.deepEqual(forPr("apps/mobile/src/a.ts"), {
      packages: ["shared", "ui", "mobile"],
      jobs: ["quality"],
    });
    assert.deepEqual(forPr("apps/api/src/app.ts", "agent-os/learnings.md"), {
      packages: ["shared", "api"],
      jobs: ["quality", "docker", "db"],
    });
    assert.deepEqual(forPr("packages/ui/src/a.tsx"), {
      packages: ["shared", "ui", "web", "mobile"],
      jobs: ["quality", "docker", "visual"],
    });
    assert.deepEqual(forPr("packages/tokens/src/theme.css").packages, PACKAGES);
    assert.deepEqual(forPr("packages/shared/src/index.ts").jobs, [
      "quality",
      "docker",
      "db",
      "visual",
    ]);
  });

  it("Given a workspace that uses another, when the other changes, then the plan runs both", () => {
    const folders = Object.fromEntries(
      ["apps", "packages"].flatMap((group) =>
        readdirSync(join(root, group)).map((name) => [name, `${group}/${name}`]),
      ),
    );
    assert.deepEqual(Object.keys(folders).sort(), [...PACKAGES].sort());

    for (const [name, folder] of Object.entries(folders)) {
      const pkg = JSON.parse(readFileSync(join(root, folder, "package.json"), "utf8"));
      const uses = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
        .filter((dep) => dep.startsWith("@jovi/"))
        .map((dep) => dep.slice("@jovi/".length));
      for (const used of [name, ...uses]) {
        const { packages } = forPr(`${folders[used]}/src/a.ts`);
        assert.ok(packages.includes(name), `${name} uses ${used}`);
      }
    }
  });

  it("Given a change in the database, the infra or the scripts, when the plan is made, then the checks that use them run", () => {
    assert.deepEqual(forPr("supabase/migrations/1_a.sql"), {
      packages: ["api"],
      jobs: ["quality", "db", "exit-plan"],
    });
    assert.deepEqual(forPr("infra/terraform/stack/main.tf"), {
      packages: ["api", "web"],
      jobs: ["quality", "infra"],
    });
    assert.deepEqual(forPr("scripts/db-test.sh").jobs, ["quality", "db"]);
    assert.deepEqual(forPr("scripts/e2e/run.mjs"), { packages: [], jobs: ["quality"] });
  });

  it("Given a file the plan does not know, or no files at all, when the plan is made, then every check runs", () => {
    for (const file of [
      "pnpm-lock.yaml",
      "package.json",
      "turbo.json",
      ".env.example",
      ".github/workflows/ci.yml",
      "scripts/ci-plan.mjs",
      "packages/new/src/a.ts",
      "something-new.txt",
    ]) {
      assert.deepEqual(forPr("agent-os/learnings.md", file), everything, file);
    }
    assert.deepEqual(forPr(), everything);
  });

  it("Given changed files on stdin, when the script runs, then it prints each job and the packages as turbo filters", () => {
    const run = spawnSync(process.execPath, [join(root, "scripts/ci-plan.mjs")], {
      encoding: "utf8",
      input: "apps/mobile/src/a.ts\n",
      env: {
        ...process.env,
        EVENT: "pull_request",
        BASE: "pre-develop",
        DRAFT: "false",
        GITHUB_OUTPUT: "",
      },
    });

    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stderr, /^quality=true$/m);
    assert.match(run.stderr, /^exit-plan=false$/m);
    assert.match(
      run.stderr,
      /^filters=--filter=@jovi\/shared --filter=@jovi\/ui --filter=@jovi\/mobile$/m,
    );
  });
});

/** Test code of a folder: tests, and the helpers under `testing/` and `test/`. */
function testFiles(folder) {
  return readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !/node_modules|\/dist/.test(entry.parentPath))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)))
    .filter((file) => /\.test\.(tsx?|mjs)$|\/test(ing)?\/.*\.tsx?$/.test(file));
}

/** Files and folders of the repo that a test names, by a path from the root or by `../`. */
function pathsRead(file) {
  const text = readFileSync(join(root, file), "utf8");
  if (!/node:fs|node:child_process/.test(text)) return [];
  const found = [...text.matchAll(/["'`]([^"'`\s$*]+)[^"'`\n]*["'`]/g)].flatMap(([, path]) =>
    path.startsWith("../") ? [relative(root, resolve(root, dirname(file), path))] : [path],
  );
  return found.filter(
    (path) =>
      /^(apps|packages|infra|design|supabase|scripts|agent-os|\.env\.example)(\/|$)/.test(path) &&
      existsSync(join(root, path)),
  );
}

describe("tests that read other folders", () => {
  const planFor = (path) =>
    planFile(statSync(join(root, path)).isDirectory() ? `${path.replace(/\/$/, "")}/x.ts` : path);

  for (const name of PACKAGES) {
    const folder = existsSync(join(root, "apps", name)) ? `apps/${name}` : `packages/${name}`;

    it(`Given a test of ${name} that reads a folder outside its package, when that folder changes, then the plan runs that test`, () => {
      const missed = testFiles(folder).flatMap((file) =>
        pathsRead(file)
          .filter((path) => path.includes("/") && !path.startsWith(folder))
          .filter((path) => {
            const { packages, jobs } = planFor(path);
            const inDb = /\.db\.test\.ts$|\/testing\//.test(file);
            return !(inDb ? jobs.includes("db") : packages?.includes(name));
          })
          .map((path) => `${file} reads ${path}`),
      );

      assert.deepEqual(missed, [], "add the reader to RULES in scripts/ci-plan.mjs");
    });
  }

  it("Given a script test that reads a file, when that file changes, then the plan runs the script tests", () => {
    const missed = testFiles("scripts")
      // This file names docs as examples only.
      .filter((file) => file !== "scripts/ci-plan.test.mjs")
      .flatMap((file) =>
        pathsRead(file)
          .filter((path) => path.includes("/") && !planFor(path).jobs.includes("quality"))
          .map((path) => `${file} reads ${path}`),
      );

    assert.deepEqual(missed, []);
  });
});
