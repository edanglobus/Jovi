// Restore end to end on a local Postgres: seed a source, dump, restore into a new database, check.
// Run by `pnpm test:restore` (not part of `pnpm verify`, like `test:db`). Needs psql, pg_dump and
// a Postgres superuser reachable with the usual PG* variables. Never skipped: no Postgres fails.
// Spec: agent-os/specs/2026-12-15-1110-restore-test
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
// A child run (the drop test) passes its own prefix so it can look for leftovers.
const prefix =
  process.env.RESTORE_DB_PREFIX ?? `jovi_restore_${process.pid}_${Math.floor(Math.random() * 1e6)}`;
const source = `${prefix}_src`;
const work = mkdtempSync(join(tmpdir(), "jovi-restore-"));
const dumpDir = join(work, "dump");

/** Runs a command with PG* settings from the env, PGDATABASE set to `db`. */
function run(command, args, { db = "postgres", env = {} } = {}) {
  // A nested `node --test` must report on its own, not to this run's test runner.
  const { NODE_TEST_CONTEXT, ...base } = process.env;
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    env: { ...base, PGDATABASE: db, ...env },
  });
  return { code: result.status, out: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

function psql(db, sqlText) {
  const result = run("psql", ["-qAtX", "-v", "ON_ERROR_STOP=1", "-c", sqlText], { db });
  if (result.code !== 0) throw new Error(`psql on ${db} failed: ${result.out}`);
  return result.out.trim();
}

function psqlFile(db, file) {
  const result = run("psql", ["-qX", "-v", "ON_ERROR_STOP=1", "-f", file], { db });
  if (result.code !== 0) throw new Error(`psql -f ${file} on ${db} failed: ${result.out}`);
}

/** PG settings in use, never the password. */
function pgSettings() {
  return ["PGHOST", "PGPORT", "PGUSER", "PGDATABASE"]
    .map((name) => `${name}=${process.env[name] ?? "(default)"}`)
    .join(" ");
}

function ourDatabases(start = prefix) {
  return psql("postgres", `select datname from pg_database where datname like '${start}%'`)
    .split("\n")
    .filter(Boolean);
}

function dropOurDatabases(start = prefix) {
  for (const db of ourDatabases(start)) psql("postgres", `drop database if exists ${db}`);
}

let dumped = false;

/** Dumps the source once, the first time a test needs it. */
function dump() {
  if (dumped) return;
  const result = run("bash", ["scripts/restore/dump.sh", dumpDir], { db: source });
  assert.equal(result.code, 0, `dump.sh failed: ${result.out}`);
  dumped = true;
}

/** Restores the dump into a new database named `${prefix}_<name>`. */
function restore(name) {
  dump();
  const db = `${prefix}_${name}`;
  const result = run("bash", ["scripts/restore/restore.sh", dumpDir, db]);
  assert.equal(result.code, 0, `restore.sh failed: ${result.out}`);
  return db;
}

function check(db) {
  return run("node", ["scripts/restore-check.mjs", "check", join(dumpDir, "manifest.json")], {
    db,
  });
}

/** A source database like a hosted one: stub, every migration with its history row, the seed. */
function makeSource() {
  psql("postgres", `create database ${source}`);
  psqlFile(source, "scripts/db/supabase-stub.sql");
  // What the Supabase CLI keeps for `db push`.
  psql(
    source,
    "create schema supabase_migrations; create table supabase_migrations.schema_migrations (version text primary key, statements text[], name text)",
  );
  const migrations = readdirSync(join(root, "supabase/migrations"))
    .filter((name) => /^\d+_.+\.sql$/.test(name))
    .sort();
  for (const name of migrations) {
    psqlFile(source, `supabase/migrations/${name}`);
    const [version, ...rest] = name.replace(/\.sql$/, "").split("_");
    psql(
      source,
      `insert into supabase_migrations.schema_migrations (version, name) values ('${version}', '${rest.join("_")}')`,
    );
  }
  psqlFile(source, "scripts/restore/seed.sql");
  return migrations.map((name) => name.split("_")[0]);
}

let versions = [];

describe("restore end to end", () => {
  before(() => {
    const probe = run("psql", ["-qAtX", "-c", "select 1"]);
    if (probe.code !== 0) {
      throw new Error(`no Postgres reachable with ${pgSettings()}: ${probe.out.trim()}`);
    }
    versions = makeSource();
  });

  after(() => {
    try {
      dropOurDatabases();
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  });

  it("Given a source database with every migration and the seed, when it is dumped, restored into a new database and checked, then every check passes", () => {
    const copy = restore("copy");

    const { code, out } = check(copy);

    assert.equal(code, 0, out);
    for (const name of ["migrations", "row counts", "ledger sums", "settlements"]) {
      assert.match(out, new RegExp(`^ok ${name}$`, "m"));
    }
    assert.doesNotMatch(out, /^fail /m);
  });

  it("Given that restored copy with one ledger entry removed, when it is checked, then the ledger check fails for that business", () => {
    const copy = restore("no_entry");
    // Bob Locks' only entry, in no settlement. Append-only triggers are off in replica mode.
    psql(
      copy,
      "set session_replication_role = replica; delete from ledger.entries where id = '00000000-0000-0000-0000-0000000183d9'",
    );

    const { code, out } = check(copy);

    assert.notEqual(code, 0);
    assert.match(out, /^fail ledger sums\b.*00000000-0000-0000-0000-00000001830b/m);
    assert.doesNotMatch(out, /^fail ledger sums\b.*00000000-0000-0000-0000-00000001830a/m);
  });

  it("Given that restored copy with one migration row removed, when it is checked, then the migrations check fails and names it", () => {
    const copy = restore("no_migration");
    const gone = versions.at(-1);
    psql(copy, `delete from supabase_migrations.schema_migrations where version = '${gone}'`);

    const { code, out } = check(copy);

    assert.notEqual(code, 0);
    assert.match(out, new RegExp(`^fail migrations\\b.*${gone}`, "m"));
  });

  it("Given the restore, when it loads the Supabase stub, then it does not install pgTAP (a plain postgres image has none)", () => {
    const copy = restore("no_pgtap");

    const installed = psql(copy, "select count(*) from pg_extension where extname = 'pgtap'");

    assert.equal(installed, "0");
  });

  it("Given no reachable Postgres, when `pnpm test:restore` runs, then it fails with a message naming the PG settings; nothing is skipped", () => {
    const nowhere = join(work, "no-postgres-here");

    const result = run("pnpm", ["test:restore"], {
      env: {
        PGHOST: nowhere,
        PGPORT: "5999",
        NODE_OPTIONS: "--test-name-pattern=every check passes",
        RESTORE_DB_PREFIX: `${prefix}_child_nopg`,
      },
    });

    assert.notEqual(result.code, 0);
    assert.match(result.out, /no Postgres reachable/);
    assert.match(result.out, new RegExp(`PGHOST=${nowhere}`));
    assert.match(result.out, /PGPORT=5999/);
    assert.match(result.out, /# skipped 0/);
  });

  it("Given a test run, when it ends, pass or fail, then its source and restored databases are dropped", () => {
    const passing = `${prefix}_child_pass`;
    const failing = `${prefix}_child_fail`;
    // A pg_dump that always fails, so the failing run stops after its source database exists.
    const brokenBin = join(work, "broken-bin");
    mkdirSync(brokenBin, { recursive: true });
    writeFileSync(
      join(brokenBin, "pg_dump"),
      "#!/bin/sh\necho 'pg_dump broken on purpose' >&2\nexit 1\n",
    );
    chmodSync(join(brokenBin, "pg_dump"), 0o755);
    const child = (start, env = {}) =>
      run("node", ["--test", "scripts/restore/restore.db.test.mjs"], {
        env: {
          NODE_OPTIONS: "--test-name-pattern=every check passes",
          RESTORE_DB_PREFIX: start,
          ...env,
        },
      });

    const passed = child(passing);
    const failed = child(failing, { PATH: `${brokenBin}:${process.env.PATH}` });

    assert.equal(passed.code, 0, passed.out);
    assert.notEqual(failed.code, 0);
    assert.match(failed.out, /pg_dump broken on purpose/);
    assert.deepEqual(ourDatabases(passing), []);
    assert.deepEqual(ourDatabases(failing), []);
  });
});
