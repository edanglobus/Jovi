// The database backup end to end on a local Postgres and a fake Google Storage. Run by
// `pnpm test:restore` next to restore.db.test.mjs (same needs, same rules).
// Spec: agent-os/specs/2026-12-22-1935-off-site-backups, agent-os/specs/2026-12-25-2200-job-by-link (b652.md)
import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { fakeGcs } from "../backup/fake-gcs.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const prefix = `jovi_backup_test_${process.pid}`;
const source = `${prefix}_src`;
const work = mkdtempSync(join(tmpdir(), "jovi-backup-test-"));
const month = new Date().toISOString().slice(0, 7);
const { NODE_TEST_CONTEXT, ...baseEnv } = process.env;
// Personal values in seed.sql that a long-term copy may not hold: customers, addresses, people.
const personal =
  /\+1555\d{7}|Carla|Gina|gina@example|1 Main St|9 Elm St|4 Oak St|7GINA44|Zoe|zoe[.-]b357|\bOlive\b|\bAnn\b|\bDan\b|Ivy|Ray says|Ray phone/;

function run(command, args, { db = "postgres", env = {} } = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    env: { ...baseEnv, PGDATABASE: db, ...env },
  });
  return { code: result.status, out: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

function must(command, args, options) {
  const { code, out } = run(command, args, options);
  assert.equal(code, 0, `${command}: ${out.slice(-2000)}`);
  return out.trim();
}

const psql = (db, sql) => must("psql", ["-qAtX", "-v", "ON_ERROR_STOP=1", "-c", sql], { db });

// What an erase in the app leaves: an invite nobody used and texts of Ray, who left the team.
const LEFTOVERS = `
insert into identity.invites (business_id, phone, name, tech_percent, token_hash, expires_at, invited_by)
  values ('00000000-0000-0000-0000-00000001830a', '+15557770001', 'Ivy Invited', 30, sha256('x'),
          now() + interval '1 day', '00000000-0000-0000-0000-0000000183a0');
insert into support.feedback (business_id, user_id, text, device, screen, app_version)
  values ('00000000-0000-0000-0000-00000001830a', '00000000-0000-0000-0000-0000000183a2', 'Ray says hi', 'Ray phone', 'help', '1');`;
const personalColumns =
  "select table_name || '|' || column_name from audit.columns where personal and table_name <> 'identity.businesses' and column_name not like 'business\\_%'";
// Check rules of tables with personal columns that do not read one of those columns.
const keptChecks = `
  select conrelid::regclass || '.' || conname from pg_constraint r
   where contype = 'c' and conrelid in (select table_name::regclass from audit.columns where personal)
     and not exists (select from audit.columns c join pg_attribute a
                         on a.attrelid = c.table_name::regclass and a.attname = c.column_name
                      where c.personal and a.attrelid = r.conrelid and a.attnum = any (r.conkey))
   order by 1`;

let gcs;
/** Runs db.mjs like the job does. Async: the fake Google server lives in this process. */
function backup(kind, env = {}) {
  return new Promise((done) => {
    const settings = {
      ...baseEnv,
      PGDATABASE: source,
      COPY_PGHOST: process.env.PGHOST || "/var/run/postgresql",
      COPY_PGPORT: process.env.PGPORT || "5432",
      COPY_PGUSER: process.env.PGUSER || process.env.USER || "root",
      BACKUP_BUCKET: "b",
      GCS_ENDPOINT: gcs.endpoint,
      GCS_ACCESS_TOKEN: "token-hunter2",
      ...env,
    };
    execFile(
      "node",
      ["scripts/backup/db.mjs", kind],
      { cwd: root, env: settings },
      (error, stdout, stderr) => done({ code: error?.code ?? 0, out: `${stdout}${stderr}` }),
    );
  });
}

const stored = (kind) => [...gcs.objects.keys()].filter((name) => name.startsWith(`${kind}/`));

/** Opens a stored archive into a folder. */
function open(name) {
  const dir = mkdtempSync(join(work, "open-"));
  writeFileSync(join(dir, "a.tar.gz"), gcs.objects.get(name));
  must("tar", ["-xzf", join(dir, "a.tar.gz"), "-C", dir]);
  return dir;
}

/** The archive's whole content as text. */
const textOf = (dir) =>
  ["db.dump", "auth.dump"]
    .map((file) => must("pg_restore", ["--file=-", join(dir, file)]))
    .concat(readFileSync(join(dir, "auth_users.csv"), "utf8"))
    .join("\n");

const manifestOf = (dir) => JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));

describe("database backup end to end", () => {
  before(() => {
    psql("postgres", `create database ${source}`);
    const file = (path) =>
      must("psql", ["-qX", "-v", "ON_ERROR_STOP=1", "-f", path], { db: source });
    file("scripts/db/supabase-stub.sql");
    psql(
      source,
      "create schema supabase_migrations; create table supabase_migrations.schema_migrations (version text primary key)",
    );
    const names = readdirSync(join(root, "supabase/migrations")).filter((n) => n.endsWith(".sql"));
    // One psql for all: much faster than one each.
    must(
      "psql",
      [
        "-qX",
        "-v",
        "ON_ERROR_STOP=1",
        ...names.sort().flatMap((n) => ["-f", `supabase/migrations/${n}`]),
      ],
      { db: source },
    );
    const versions = names.map((n) => `('${n.split("_")[0]}')`).join(",");
    psql(source, `insert into supabase_migrations.schema_migrations values ${versions}`);
    file("scripts/restore/seed.sql");
    psql(source, LEFTOVERS);
    psql(
      source,
      "update auth.users set email = 'zoe-b357@example.com' where phone = '+15550018312'",
    );
  });

  beforeEach(async () => {
    await gcs?.close();
    gcs = await fakeGcs();
  });

  after(async () => {
    await gcs?.close();
    const names = psql(
      "postgres",
      `select datname from pg_database where datname like '${prefix}%'`,
    );
    for (const name of names.split("\n").filter(Boolean)) psql("postgres", `drop database ${name}`);
    rmSync(work, { recursive: true, force: true });
  });

  it("Given a source, when the daily backup runs, then it is restored and checked first, then stored, and the stored archive restores and passes the check", async () => {
    gcs.objects.set(`monthly/${month}.tar.gz`, Buffer.from("made before"));

    const { code, out } = await backup("daily");

    assert.equal(code, 0, out);
    assert.match(out, /backup download: about 0\.\d GB in 30 days \(1 backups\)/);
    assert.ok(out.indexOf("ok ledger sums") < out.indexOf("backup: stored daily/"), out);
    const [name] = stored("daily");
    const dir = open(name);
    const copy = `${prefix}_copy`;
    must("bash", ["scripts/restore/restore.sh", dir, copy]);
    const check = must("node", ["scripts/restore-check.mjs", "check", join(dir, "manifest.json")], {
      db: copy,
    });
    assert.doesNotMatch(check, /^fail/m);
    // Logins are in it, so people can log in after a real restore; sessions are not.
    const text = textOf(dir);
    assert.match(text, /COPY auth\.users[\s\S]*zoe-b357@example\.com/);
    assert.match(text, /COPY auth\.identities/);
    assert.doesNotMatch(text, /COPY auth\.(sessions|refresh_tokens)/);
    // A month that has its copy: no second one is made.
    assert.equal(gcs.objects.get(`monthly/${month}.tar.gz`).toString(), "made before");
    assert.equal(stored("monthly").length, 1);
    // Nothing of the run is left on the server.
    assert.equal(
      psql("postgres", "select count(*) from pg_database where datname ~ '^jovi_backup_[0-9]'"),
      "0",
    );
  });

  it("Given a source that changes during the dump, when it is dumped, then the dump and the manifest show the same moment and the backup passes", async () => {
    // A pg_dump that adds a customer right before it runs: after the manifest was read.
    const real = must("bash", ["-c", "command -v pg_dump"]);
    const bin = join(work, "busy-bin");
    mkdirSync(bin);
    const insert = `insert into customers.customers (business_id, phone, name) values ('00000000-0000-0000-0000-00000001830a', '+15559990001', 'Busy')`;
    writeFileSync(
      join(bin, "pg_dump"),
      `#!/bin/sh\ncase "$*" in *db.dump*) PGOPTIONS= psql -qX -c "${insert}" >/dev/null;; esac\nexec "${real}" "$@"\n`,
      { mode: 0o755 },
    );

    const { code, out } = await backup("release", { PATH: `${bin}:${process.env.PATH}` });

    assert.equal(code, 0, out);
    assert.equal(psql(source, "select count(*) from customers.customers where name = 'Busy'"), "1");
    assert.doesNotMatch(textOf(open(stored("release")[0])), /Busy/);
  });

  it("Given an archive that fails its restore check, when a release backup runs, then nothing is stored and it exits not zero", async () => {
    // A pg_restore that loses one ledger entry.
    const real = must("bash", ["-c", "command -v pg_restore"]);
    const bin = join(work, "lossy-bin");
    mkdirSync(bin);
    writeFileSync(
      join(bin, "pg_restore"),
      `#!/bin/sh\n"${real}" "$@" || exit 1\nfor a in "$@"; do case "$a" in --file=*.sql) sed -i '/^00000000-0000-0000-0000-0000000183d9/d' "\${a#--file=}";; esac; done\n`,
      { mode: 0o755 },
    );

    const { code, out } = await backup("release", { PATH: `${bin}:${process.env.PATH}` });

    assert.notEqual(code, 0);
    assert.match(out, /^fail ledger sums/m);
    assert.match(out, /::error::backup release: restore check failed/);
    assert.equal(gcs.objects.size, 0);
  });

  it("Given a month with no monthly copy, when the daily backup runs, then a monthly copy is stored in which no person's or customer's data is left and the ledger is the same", async () => {
    const { code, out } = await backup("daily");

    assert.equal(code, 0, out);
    const daily = open(stored("daily")[0]);
    const monthly = open(`monthly/${month}.tar.gz`);
    assert.match(textOf(daily), personal);
    const text = textOf(monthly);
    const left = text.split("\n").find((line) => personal.test(line));
    assert.equal(left, undefined);
    // Every column marked personal, seeded here or not, but the business's own details. (Restoring
    // runs the app's erase again, which writes these two fillers.)
    const copy = `${prefix}_monthly`;
    must("bash", ["scripts/restore/restore.sh", monthly, copy]);
    const counts = psql(copy, personalColumns)
      .split("\n")
      .map((row) => row.split("|"))
      .map(
        ([table, column]) =>
          `select '${table}.${column}' from ${table} having count(*) filter (where ${column}::text not in ('erased', '{}')) > 0`,
      );
    assert.ok(counts.length > 30);
    assert.equal(psql(copy, counts.join(" union all ")), "");
    // Only checks on an emptied column may go; amount and status checks stay.
    assert.equal(psql(copy, keptChecks), psql(source, keptChecks));
    assert.deepEqual(manifestOf(monthly).ledger, manifestOf(daily).ledger);
    assert.equal(manifestOf(monthly).tables["jobs.jobs"], manifestOf(daily).tables["jobs.jobs"]);
  });

  it("Given an outside tech, when the monthly copy is made, then it has their row and share, and no name or phone of them", async () => {
    const { code, out } = await backup("daily");

    assert.equal(code, 0, out);
    const daily = textOf(open(stored("daily")[0]));
    const monthly = textOf(open(`monthly/${month}.tar.gz`));
    assert.match(daily, /Otis Reed\t\+15550018309\t45/);
    assert.match(monthly, /COPY identity\.outside_techs[^;]*;\n[^\n]*0000000183a9\t\\N\t\\N\t45/);
    assert.doesNotMatch(monthly, /Otis|5550018309/);
  });

  it("Given the download size can't be read, when the daily backup runs, then every backup is stored, it passes and the log says so", async () => {
    // Only the download count lists daily/.
    gcs.refuse = (method, query) => method === "GET" && query.get("prefix") === "daily/";
    const { code, out } = await backup("daily");

    assert.equal(code, 0, out);
    assert.equal(stored("daily").length, 1);
    assert.equal(stored("monthly").length, 1);
    assert.match(out, /::warning::backup download: could not be measured/);
  });

  it("Given any run, when its log is read, then it holds no password, key, url or row value", async () => {
    const frequent = await backup("frequent");
    gcs.next.push({ status: 403 });
    const refused = await backup("frequent");

    assert.equal(frequent.code, 0, frequent.out);
    assert.match(frequent.out, /backup: stored frequent\/\S+ \(\d+ kB, read back\)/);
    assert.equal(refused.code, 1);
    assert.match(refused.out, /::error::backup frequent: storage put: status 403/);
    for (const { out } of [frequent, refused]) {
      assert.doesNotMatch(out, /hunter2|127\.0\.0\.1|secret detail/);
      assert.doesNotMatch(out, personal);
    }
  });
});
