// The release gate, the image tag and the jobs' rights.
// Spec: agent-os/specs/2026-12-22-1935-off-site-backups
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { envImages, imageTag, SOURCES } from "./image.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8");
const work = mkdtempSync(join(tmpdir(), "jovi-release-"));
after(() => rmSync(work, { recursive: true, force: true }));

/** Runs release.sh with a fake gcloud: `describe` finds the job on try `foundOn`. */
function release({ foundOn = 1, missing = "NOT_FOUND: no job", execute = 0 }) {
  const dir = mkdtempSync(join(work, "run-"));
  writeFileSync(
    join(dir, "gcloud"),
    `#!/bin/sh
echo "$*" >> ${dir}/calls
case "$*" in
  *"jobs describe"*)
    [ "$(grep -c describe ${dir}/calls)" -ge ${foundOn} ] && exit 0
    echo "${missing}" >&2; exit 1 ;;
  *"jobs execute"*) exit ${execute} ;;
esac
exit 9
`,
    { mode: 0o755 },
  );
  const { GITHUB_STEP_SUMMARY, ...env } = process.env;
  const result = spawnSync("bash", ["scripts/backup/release.sh", "p", "r"], {
    cwd: root,
    encoding: "utf8",
    env: { ...env, PATH: `${dir}:${env.PATH}`, WAIT_TRIES: "3", WAIT_SECONDS: "0" },
  });
  const calls = readFileSync(join(dir, "calls"), "utf8").trim().split("\n");
  return { code: result.status, out: `${result.stdout}${result.stderr}`, calls };
}

describe("release gate", () => {
  it("Given the backup job succeeds, when a release asks for it, then the release goes on", () => {
    const { code, calls } = release({});

    assert.equal(code, 0);
    assert.match(calls.at(-1), /run jobs execute backup-release .*--wait/);
  });

  it("Given the backup fails, when a release asks for it, then the step fails", () => {
    const { code, out } = release({ execute: 1 });

    assert.equal(code, 1);
    assert.match(out, /::error::The backup before this release failed, so the release stops/);
  });

  it("Given the job does not exist yet, when a release asks for it, then it waits, and fails after the limit", () => {
    assert.equal(release({ foundOn: 3 }).code, 0);

    const never = release({ foundOn: 99 });
    assert.equal(never.code, 1);
    assert.equal(never.calls.length, 3);
    assert.match(never.out, /::error::No backup job/);

    // Any other error is no reason to wait.
    assert.equal(release({ foundOn: 99, missing: "invalid project" }).calls.length, 1);
  });

  it("Given db-migrate.yml, when it is read, then no migration step runs before the backup succeeded", () => {
    const [, backup, migrate] = read(".github/workflows/db-migrate.yml").split(
      /^ {2}(?:backup|migrate):$/m,
    );

    assert.match(backup, /run: scripts\/backup\/release\.sh/);
    assert.doesNotMatch(backup, /continue-on-error|secrets\./);
    assert.match(migrate, /^ {4}needs: backup$/m);
    // The job's own `if` keeps the default "only when needs succeeded".
    assert.match(migrate, /^ {4}if: github\.ref == 'refs\/heads\/develop'$/m);
    assert.match(migrate, /db push/);
  });

  it("Given deploy.yml and deploy-env.yml, when they are read, then prod backs up before the new version starts, and a rollback does not", () => {
    const prod = read(".github/workflows/deploy.yml").match(/^ {2}prod:\n(?: {4}.*\n|\n)+/m)[0];
    const env = read(".github/workflows/deploy-env.yml");

    assert.match(prod, /^ {6}backup: true$/m);
    const at = env.indexOf("scripts/backup/release.sh");
    assert.ok(at > 0 && at < env.indexOf("gcloud run deploy jovi-api"));
    assert.match(
      env,
      /if: inputs\.backup && !inputs\.rollback\n\s+run: scripts\/backup\/release\.sh/,
    );
  });

  it("Given each env's tfvars, when it names a backup image, then its tag is the hash of the image's source files", () => {
    const images = envImages();

    assert.ok(images.length > 0);
    for (const { name, tag } of images) {
      assert.equal(tag, imageTag(), `${name}: run node scripts/backup/image.mjs --write`);
    }
    const copied = read("scripts/backup/Dockerfile")
      .replaceAll("\\\n", " ")
      .match(/^COPY scripts.*$/gm)
      .flatMap((line) => line.split(/\s+/).slice(1, -1));
    assert.deepEqual(
      [...copied, "scripts/backup/Dockerfile"].sort(),
      [...SOURCES].sort(),
      "image.mjs SOURCES and the Dockerfile differ",
    );
  });

  it("Given the Terraform module, when it is read, then backup jobs can create and list but not read, change or delete objects, and only the files job gets the Storage key", () => {
    const jobs = read("infra/terraform/modules/backup/jobs.tf");

    const roles = [...jobs.matchAll(/"roles\/storage\.(\w+)"/g)].map((match) => match[1]);
    // objectViewer is the restore test's own identity.
    assert.deepEqual(roles, ["objectCreator", "legacyBucketReader", "objectViewer"]);
    assert.match(jobs, /resource "google_storage_bucket_iam_member" "reader" \{[^}]*objectViewer/);
    assert.equal(jobs.match(/SUPABASE_SECRET_KEY/g).length, 1);
    assert.match(jobs, /files-storage-key = \{ identity = "files"/);
  });
});
