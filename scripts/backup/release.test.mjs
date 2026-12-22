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
function release({ foundOn = 1, missing = "NOT_FOUND: no job", execute = 0, refused = 0 }) {
  const dir = mkdtempSync(join(work, "run-"));
  writeFileSync(
    join(dir, "gcloud"),
    `#!/bin/sh
echo "$*" >> ${dir}/calls
case "$*" in
  *"jobs describe"*)
    [ "$(grep -c describe ${dir}/calls)" -ge ${foundOn} ] && exit 0
    echo "${missing}" >&2; exit 1 ;;
  *"jobs execute"*)
    [ "$(grep -c execute ${dir}/calls)" -le ${refused} ] && echo "PERMISSION_DENIED" >&2 && exit 1
    exit ${execute} ;;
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
    const { code, out, calls } = release({ execute: 1 });

    assert.equal(code, 1);
    assert.equal(calls.filter((call) => call.includes("execute")).length, 1);
    assert.match(out, /::error::The backup before this release failed, so the release stops/);
  });

  it("Given the right to start it was just granted, when a release asks for a backup, then a refusal is tried again up to the limit", () => {
    assert.equal(release({ refused: 2 }).code, 0);
    assert.equal(release({ refused: 99 }).code, 1);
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

  it("Given deploy.yml and deploy-env.yml, when they are read, then prod backs up before the new version starts, and only a rollback to a version that was live skips it", () => {
    const prod = read(".github/workflows/deploy.yml").match(/^ {2}prod:\n(?: {4}.*\n|\n)+/m)[0];
    const env = read(".github/workflows/deploy-env.yml");

    assert.match(prod, /^ {6}backup: true$/m);
    const at = env.indexOf("scripts/backup/release.sh");
    assert.ok(at > 0 && at < env.indexOf("gcloud run deploy jovi-api"));
    assert.match(prod, /release_tag: \$\{\{ needs\.plan\.outputs\.release_tag \}\}/);
    assert.match(env, /if: inputs\.backup\n/);
    assert.match(
      env,
      /"\$ROLLBACK" = "true"[\s\S]*:\$RELEASE_TAG"[\s\S]*exit 0\n\s+fi\n\s+scripts\/backup\/release\.sh/,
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

  it("Given the Terraform module, when it is read, then backup jobs can create and list but not delete objects, and only the files job gets the Storage key", () => {
    const jobs = read("infra/terraform/modules/backup/jobs.tf");

    const access = Object.fromEntries(
      [...jobs.matchAll(/role\s+= "roles\/storage\.(\w+)"\n\s+members = (.*)/g)].map((m) => [
        m[1],
        m[2],
      ]),
    );
    const withJobs = Object.keys(access).filter((role) =>
      access[role].includes("google_service_account.job"),
    );
    assert.deepEqual(withJobs, [
      "objectCreator",
      "legacyBucketReader",
      "legacyObjectOwner",
      "legacyObjectReader",
    ]);
    // Authoritative, so Google's default "project viewers may read objects" is gone.
    assert.match(jobs, /resource "google_storage_bucket_iam_policy" "backups"/);
    assert.doesNotMatch(jobs, /google_storage_bucket_iam_(member|binding)/);
    assert.doesNotMatch(access.objectViewer, /projectViewer|projectEditor/);
    assert.equal(jobs.match(/SUPABASE_SECRET_KEY/g).length, 1);
    assert.match(jobs, /files-storage-key = \{ identity = "files"/);
  });

  it("Given the Terraform module, when it is read, then only the marks job may edit objects, only under `files/`, it gets no secret, and only marked files are deleted", () => {
    const jobs = read("infra/terraform/modules/backup/jobs.tf");
    const edit = jobs.match(/role += "roles\/storage\.legacyObjectOwner"[\s\S]+?\n {2}}\n/g);

    assert.equal(edit?.length, 1);
    assert.match(edit[0], /members = \[google_service_account\.job\["marks"\]\.member\]/);
    assert.match(jobs, /identity = "marks", memory = "1Gi"\n\s+env\s+= \{\}, secrets = \{\}/);
    const writes = jobs.match(/writes_to = \{\n([\s\S]+?)\n {2}\}/)[1].replace(/\s+/g, " ");
    assert.equal(
      writes.trim(),
      'db = ["frequent", "daily", "release", "monthly"] files = ["files", "marks"] code = ["code"]',
    );
    assert.match(edit[0], /resource\.name\.startsWith\(.*local\.objects}\/files\/.*\)/);
    // These could delete or replace a backup.
    assert.doesNotMatch(jobs, /roles\/storage\.(objectAdmin|objectUser|admin|legacyBucketWriter)/);
    const keep = read("infra/terraform/modules/backup/variables.tf").match(
      /"keep_days"[\s\S]+?\n}\n/,
    )[0];
    assert.doesNotMatch(keep, /files/);
    const bucket = read("infra/terraform/modules/backup/main.tf");
    assert.match(
      bucket,
      /days_since_custom_time = var\.keep_gone_files_days\n\s+matches_prefix += \["files\/"\]/,
    );
  });

  it("Given an environment's database schedule, when it is read, then only the frequent job follows it, dev has none and prod runs every 6 hours", () => {
    const jobs = read("infra/terraform/modules/backup/jobs.tf");
    const stack = read("infra/terraform/stack/main.tf");

    assert.match(jobs, /frequent = \{\n\s+schedule = var\.database_schedule,/);
    assert.match(jobs, /var\.database_schedule == "" \? \{\} : \{\n\s+frequent = /);
    assert.match(read("infra/terraform/envs/dev.tfvars"), /database_schedule\s+= ""/);
    assert.match(
      read("infra/terraform/envs/prod.tfvars"),
      /database_schedule\s+= "7 \*\/6 \* \* \*"/,
    );
    assert.match(stack, /database_schedule\s+= var\.backup\.database_schedule/);
  });
});
