// The release gate, the image tag and the jobs' rights.
// Spec: agent-os/specs/2026-12-22-1935-off-site-backups,
// agent-os/specs/2026-12-22-2102-backup-read-only-login,
// agent-os/specs/2026-12-23-0006-backup-files-read-only
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

/** Terraform text without comments, each run of spaces and line breaks as one space. */
const terraform = (path) =>
  read(`infra/terraform/${path}`)
    .replace(/^\s*#.*$| # .*$/gm, "")
    .replace(/\s+/g, " ");

/** One block of that text, from `start` to its closing brace. */
function block(text, start) {
  const from = text.indexOf(start);
  assert.notEqual(from, -1, `not in the Terraform: ${start}`);
  let depth = 0;
  for (let at = text.indexOf("{", from); at < text.length; at++) {
    if (text[at] === "{") depth++;
    if (text[at] === "}" && --depth === 0) return text.slice(from, at + 1);
  }
  return assert.fail(`no end: ${start}`);
}

/** The whole backup module: a block may sit in any of its files. */
const backupModule = () =>
  readdirSync(join(root, "infra/terraform/modules/backup"))
    .filter((name) => name.endsWith(".tf"))
    .map((name) => terraform(`modules/backup/${name}`))
    .join(" ");

describe("read-only backup login in Terraform", () => {
  const databaseJobs = ["daily", "release", "files", "frequent"];

  it("Given no `read_only_login`, when the Terraform is read, then it is `false` and the jobs keep the owner's login", () => {
    const jobs = backupModule();

    assert.match(
      terraform("stack/variables.tf"),
      /read_only_login = optional\(bool, false\)/,
      "stack: backup.read_only_login",
    );
    assert.match(terraform("stack/main.tf"), /read_only_login = var\.backup\.read_only_login/);
    const variable = block(jobs, 'variable "read_only_login"');
    assert.match(variable, /type = bool default = false/);
    assert.match(
      block(jobs, "database_env ="),
      /PGUSER = var\.read_only_login \? \S+ : var\.database\.user /,
    );
    assert.match(
      block(jobs, "database_secrets ="),
      /PGPASSWORD = var\.read_only_login \? \S+ : var\.database\.password_secret /,
    );
  });

  it("Given `read_only_login = true`, when the Terraform is read, then the four database jobs use `jovi_backup` and its secret, and only the identity of `backup-login` may read the owner's password", () => {
    const jobs = backupModule();

    assert.match(
      block(jobs, "database_env ="),
      /PGUSER = var\.read_only_login \? var\.database\.read_only_user : /,
    );
    assert.match(
      terraform("stack/main.tf"),
      /read_only_user = "jovi_backup\.\$\{module\.supabase\.project_ref\}"/,
    );
    assert.match(
      block(jobs, "database_secrets ="),
      /PGPASSWORD = var\.read_only_login \? google_secret_manager_secret\.login_password\.secret_id : /,
    );
    assert.match(
      jobs,
      /resource "google_secret_manager_secret" "login_password" \{[^}]*secret_id = "backup-db-password"/,
    );
    for (const name of databaseJobs) {
      const job = block(jobs, ` ${name} = { schedule`);
      assert.match(job, /local\.database_env\b/, name);
      assert.match(job, /local\.database_secrets\b/, name);
      assert.doesNotMatch(job, /var\.database\./, name);
    }
    // The two identities follow the switch; the owner's password is left to `login` alone.
    const rest = jobs.slice(jobs.indexOf("secret_access = merge("));
    const rights = rest.slice(0, rest.indexOf('resource "'));
    assert.match(
      rights,
      /for name in \["db", "files"\] : "\$\{name\}-password" => \{ identity = name, secret = local\.database_secrets\.PGPASSWORD \}/,
    );
    const ofOwner = rights.match(/identity = \S+ secret = var\.database\.password_secret/g);
    assert.deepEqual(ofOwner, ['identity = "login", secret = var.database.password_secret']);
  });

  it("Given a switch of the login, when the Terraform is read, then the new secret right is made before the old one goes", () => {
    const jobs = backupModule();

    const right = block(jobs, 'resource "google_secret_manager_secret_iam_member" "job"');

    assert.match(right, /lifecycle \{ create_before_destroy = true \}/);
    // Same key before and after, so Terraform replaces the right: only then the order above counts.
    assert.match(jobs, /for name in \["db", "files"\] : "\$\{name\}-password" =>/);
    assert.match(
      block(jobs, 'resource "google_cloud_run_v2_job" "this"'),
      /depends_on = \[[^\]]*google_secret_manager_secret_iam_member\.job\b/,
    );
  });

  it("Given the job `backup-login`, when the Terraform is read, then it has no schedule, no right on the bucket, and the release workflow can't start it", () => {
    const jobs = backupModule();

    const job = block(jobs, " login = { schedule");
    const bucket = block(jobs, 'data "google_iam_policy" "bucket"');
    const deployer = block(jobs, 'resource "google_cloud_run_v2_job_iam_member" "deployer"');

    assert.match(job, /schedule = null, identity = "login"/);
    // Every member of the bucket's policy by name: `values(...job)` would take in the new identity.
    assert.doesNotMatch(bucket, /values\(google_service_account\.job\)/);
    assert.doesNotMatch(bucket, /job\["login"\]/);
    for (const [loop] of bucket.matchAll(/for [^:\]]*in google_service_account\.job\b[^\]]*\]/g)) {
      assert.match(loop, /if \w+ != "login"/);
    }
    assert.doesNotMatch(block(jobs, "writes_to ="), /login/);
    assert.match(deployer, /for name, job in local\.jobs : name => job if name == "release"/);
    assert.equal(jobs.match(/var\.deployer_email/g).length, 2);
    assert.match(read("scripts/backup/entrypoint.sh"), /\blogin\b/);
  });

  it("Given the job `backup-login`, when the Terraform is read, then a failed run is not started again; the other jobs try once more", () => {
    const job = block(backupModule(), 'resource "google_cloud_run_v2_job" "this"');

    assert.match(job, /max_retries = each\.key == "login" \? 0 : 1 /);
  });

  it("Given the new password, when the Terraform is read, then it is made with write-only arguments and is in no output", () => {
    const all = backupModule();

    assert.match(all, /ephemeral "random_password" "login" \{/);
    const version = block(all, 'resource "google_secret_manager_secret_version" "login_password"');
    assert.match(version, /secret_data_wo = ephemeral\.random_password\.login\.result/);
    assert.match(version, /secret_data_wo_version = var\.\w+/);
    assert.doesNotMatch(all, /resource "random_password"|secret_data =/);
    for (const path of ["modules/backup/outputs.tf", "stack/outputs.tf"]) {
      assert.doesNotMatch(terraform(path), /password|ephemeral/, path);
    }
  });
});

describe("read-only file backup key in Terraform", () => {
  const newKey = "google_secret_manager_secret.storage_key.secret_id";
  const secretKey = "var.supabase_secret_key_secret";
  /** The module as it is with the switch on or off: of each `switch ? a : b` only the one that counts. */
  const withSwitch = (on) =>
    backupModule().replace(
      /var\.read_only_storage \? (\{[^{}]*\}|\S+) : (\{[^{}]*\}|[^\s,)}]+)/g,
      (_all, yes, no) => (on ? yes : no),
    );
  /** The identities that may read a secret, by the list of rights. */
  const readersOf = (text, secret) => {
    const rest = text.slice(text.indexOf("secret_access = merge("));
    const rights = rest.slice(0, rest.indexOf('resource "'));
    return [...rights.matchAll(/identity = "?(\w+)"?, secret = ([\w.]+)/g)]
      .filter((right) => right[2] === secret)
      .map((right) => right[1])
      .sort();
  };

  it("Given no `read_only_storage`, when the Terraform is read, then it is `false` in every environment and `backup-files` keeps `supabase-secret-key`", () => {
    const off = withSwitch(false);

    // The default counts for every environment that does not name it.
    assert.match(
      terraform("stack/variables.tf"),
      /read_only_storage = optional\(bool, false\)/,
      "stack: backup.read_only_storage",
    );
    assert.match(terraform("stack/main.tf"), /read_only_storage = var\.backup\.read_only_storage/);
    assert.match(block(off, 'variable "read_only_storage"'), /type = bool default = false/);
    const files = block(off, " files = { schedule");
    assert.ok(files.includes(`SUPABASE_SECRET_KEY = ${secretKey}`), files);
    assert.doesNotMatch(files, /BACKUP_STORAGE_KEY/);
    assert.deepEqual(readersOf(off, secretKey), ["files"]);
    assert.match(
      terraform("stack/main.tf"),
      /supabase_secret_key_secret = module\.secrets\.ids\["supabase-secret-key"\]/,
    );
  });

  it("Given `read_only_storage = true`, when the Terraform is read, then `backup-files` gets the new key and the publishable key, and no backup identity may read `supabase-secret-key`", () => {
    const on = withSwitch(true);

    const files = block(on, " files = { schedule");
    assert.ok(files.includes(`BACKUP_STORAGE_KEY = ${newKey}`), files);
    assert.match(files, /SUPABASE_PUBLISHABLE_KEY = var\.supabase_publishable_key/);
    assert.doesNotMatch(files, /SUPABASE_SECRET_KEY/);
    assert.match(
      terraform("stack/main.tf"),
      /supabase_publishable_key = var\.supabase_publishable_key/,
    );
    // Nowhere in the module, so in no right and no job.
    assert.ok(!on.includes(secretKey), "the secret key is still used with the switch on");
  });

  it("Given `read_only_storage = true` without `read_only_login = true`, when Terraform runs, then it stops and says so", () => {
    const settings = block(terraform("stack/variables.tf"), 'variable "backup"');

    assert.match(
      settings,
      /validation \{ condition = !var\.backup\.read_only_storage \|\| var\.backup\.read_only_login error_message = "[^"]*read_only_storage[^"]*read_only_login[^"]*" \}/,
    );
  });

  // Else anyone could ask `files.backup_may_read` directly. pgTAP can't see this list.
  it("Given the API settings, when the Terraform is read, then the schema `files` is not open to the API", () => {
    const lists = [
      ...terraform("modules/supabase-project/main.tf").matchAll(/db_schema = "([^"]*)"/g),
    ];

    assert.equal(lists.length, 1);
    const schemas = lists[0][1].split(",").map((name) => name.trim());
    assert.ok(schemas.includes("public"));
    assert.ok(!schemas.includes("files"), "the API opens the schema files");
  });

  it("Given a switch, when the Terraform is read, then the new secret right is made before the old one goes", () => {
    const rightOf = (text) =>
      text.match(/files-storage-key = \{ identity = "files", secret = ([\w.]+) \}/)?.[1];
    const jobs = backupModule();

    // Same key before and after, so Terraform replaces the right: only then its order counts.
    assert.equal(rightOf(withSwitch(false)), secretKey);
    assert.equal(rightOf(withSwitch(true)), newKey);
    assert.match(
      block(jobs, 'resource "google_secret_manager_secret_iam_member" "job"'),
      /lifecycle \{ create_before_destroy = true \}/,
    );
    const needs = block(jobs, 'resource "google_cloud_run_v2_job" "this"').match(
      /depends_on = \[([^\]]*)\]/,
    )[1];
    assert.match(needs, /google_secret_manager_secret_iam_member\.job\b/);
    // Cloud Run refuses a job whose secret is still empty.
    assert.match(needs, /google_secret_manager_secret_version\.storage_key\b/);
  });

  it("Given the new key, when the Terraform is read, then it is made with write-only arguments, is in no output, and only the identities `files` and `login` may read it", () => {
    const all = backupModule();

    assert.match(block(all, 'ephemeral "random_password" "storage_key"'), /length = 48 /);
    assert.match(
      block(all, 'resource "google_secret_manager_secret" "storage_key"'),
      /secret_id = "backup-storage-key"/,
    );
    const version = block(all, 'resource "google_secret_manager_secret_version" "storage_key"');
    assert.match(version, /secret_data_wo = ephemeral\.random_password\.storage_key\.result/);
    assert.match(version, /secret_data_wo_version = var\.storage_key_version/);
    assert.match(
      terraform("stack/main.tf"),
      /storage_key_version = var\.backup\.storage_key_version/,
    );
    assert.doesNotMatch(all, /resource "random_password"|secret_data =/);
    for (const path of ["modules/backup/outputs.tf", "stack/outputs.tf"]) {
      assert.doesNotMatch(terraform(path), /storage_key|storage-key|ephemeral/, path);
    }
    assert.deepEqual(readersOf(withSwitch(true), newKey), ["files", "login"]);
    // Rights on secrets are given in one place only, the list read above.
    assert.equal(all.match(/resource "google_secret_manager_secret_iam_\w+"/g).length, 1);
    const login = block(all, " login = { schedule");
    assert.ok(login.includes(`BACKUP_STORAGE_KEY = ${newKey}`), login);
  });
});
